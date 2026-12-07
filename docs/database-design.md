# データベース設計書

## FitLog

ER 図・テーブル定義・列挙値・インデックスを定義する。使う技術は [tech-stack.md](./tech-stack.md)（PostgreSQL = Neon Free・Drizzle）、機能は [features.md](./features.md) を正とする。

> **書き方:** 列名は `snake_case`。Drizzle のスキーマ（`pgTable`）の名前もこれにそろえる。
> **実装を正とする:** 実装でスキーマが変わったら、本書を直す。

---

## 1. ER 図

```mermaid
erDiagram
    users ||--o| group_members : "入れるのは1グループ"
    groups ||--o{ group_members : "最大5人"
    groups ||--o{ invitations : ""
    users ||--o{ records : "つける"
    users ||--o{ exercises : "自分用の種目を追加"
    records ||--o{ workout_sets : "筋トレのセット"
    records ||--o| run_details : "ランの詳細"
    records ||--o| videos : "1記録に1本"
    exercises ||--o{ workout_sets : ""
    records ||--o{ reactions : ""
    records ||--o{ comments : ""
    users ||--o{ reactions : ""
    users ||--o{ comments : ""
    users ||--o{ routines : "最大5つ"
    routines ||--|{ routine_sets : "中身"
    exercises ||--o{ routine_sets : ""

    users {
        text id PK
        text name
        text email
        jsonb avatar
    }
    groups {
        uuid id PK
        text name
        text description
        text background
        timestamptz mission_changed_at
        text mission_changed_by FK
    }
    group_members {
        uuid group_id PK
        text user_id PK
        timestamptz joined_at
    }
    invitations {
        uuid id PK
        uuid group_id FK
        text token_hash
        timestamptz expires_at
    }
    exercises {
        uuid id PK
        text name
        body_part body_part
        text created_by FK
    }
    records {
        uuid id PK
        text user_id FK
        record_kind kind
        timestamptz recorded_at
        date local_date
        boolean late
        text copied_from_user_id FK
    }
    workout_sets {
        uuid id PK
        uuid record_id FK
        uuid exercise_id FK
        smallint set_no
        numeric weight_kg
        smallint reps
    }
    run_details {
        uuid record_id PK
        integer distance_m
        integer duration_s
        jsonb route
    }
    routines {
        uuid id PK
        text user_id FK
        text name
    }
    routine_sets {
        uuid routine_id PK
        uuid exercise_id PK
        smallint set_no PK
        smallint position
        numeric weight_kg
        smallint reps
    }
    videos {
        uuid id PK
        uuid record_id FK
        text s3_key
        timestamptz visible_until
    }
    reactions {
        uuid id PK
        uuid record_id FK
        text user_id FK
        text stamp_key
    }
    comments {
        uuid id PK
        uuid record_id FK
        text user_id FK
        text body
    }
```

認証のテーブル（`sessions`・`accounts`・`verifications`）は better-auth が作るので、本書には載せない。表名は複数形（`usePlural: true`）で、実際の定義は実装の `backend/src/db/schema.ts` が正。

### 設計のポイント

- **端末で作る ID（UUID）を主キーにする**（`records`・`workout_sets`・`reactions`・`comments`）。オフラインで作った記録が、再送されても二重にならないため（F-30）。API は、同じ ID が来たら新しく作らず成功を返す（`INSERT ... ON CONFLICT (id) DO NOTHING`）
- **`records` は「1回の記録の入れ物」**。筋トレ・ラン・休みの3種類を `kind` で分け、種類ごとの中身は `workout_sets`（筋トレ）・`run_details`（ラン）に持つ。休みは中身がない。足跡・7マス・仲間の一覧が `records` だけで引けるようにするため
- **日付は `local_date`（日本時間の日付）を列に持つ**。`recorded_at` は端末の時刻（UTC で保存）で、`local_date` はサーバーが `recorded_at` から Asia/Tokyo で出す。「7マス」「おかえり」「週の合計」を、時刻の計算なしに日付の比較だけで引けるようにするため（リスク #3）
- **1人1グループ**を DB の制約で守る（`group_members.user_id` を一意にする）。人数の上限 5 人は制約では守れないので、参加の処理で数え直す。**トランザクションで囲むだけでは足りない**: PostgreSQL の既定（READ COMMITTED）では、2人が同時に「4人」と数えて、両方が追加して6人になる。**数える前に `groups` の行を `SELECT ... FOR UPDATE` でロックする**（トランザクション単位のロックなので、Neon の PgBouncer のトランザクションモードでも使える。公式: https://www.postgresql.org/docs/current/transaction-iso.html）
- **集計用のテーブルは作らない**。週・月の合計、ヒートマップ、7マスは、その都度 `records`・`workout_sets` から集計する（少人数で件数が少ないため。遅くなったら見直す）
- **画面で組み立てるキャラ（決定11）の設定は、`users.avatar` の1列に持つ**（jsonb）

---

## 2. テーブル定義

### users（ユーザー）※ better-auth が管理する表に列を足す

| 列名 | 型 | 制約 | 説明 |
|------|-----|------|------|
| id | text | PK | better-auth が作る ID |
| name | text | NOT NULL | 表示名（1〜20字） |
| email | text | NOT NULL・UNIQUE | メールアドレス |
| email_verified | boolean | NOT NULL | better-auth の列 |
| image | text |  | better-auth の列（使わない） |
| avatar | jsonb | NOT NULL | キャラの設定。`{"body":"A","hair":1,"hairColor":"brown","shirtColor":"teal","pantsColor":"navy","accessory":"none"}`（`accessory` は D6 PR-3 で追加。無い古い行は none として扱う＝マイグレーション不要）。既定値は体型 A・髪型 1・既定の色 |
| feed_seen_at | timestamptz | NULL可 | 最後に仲間タブを見た時刻（F4 の新着の印）。これより後に来た仲間の記録・自分の記録への反応が「新着」。NULL＝一度も見ていない（基準は created_at）。**端末ではなくサーバーに持つ**（スマホと PC で同じ印にするため。端末保存は端末をまたいで同期しない）。`0013_users_feed_seen_at.sql` |
| created_at | timestamptz | NOT NULL |  |
| updated_at | timestamptz | NOT NULL |  |

### groups（グループ）

| 列名 | 型 | 制約 | 説明 |
|------|-----|------|------|
| id | uuid | PK | |
| name | text | NOT NULL | 1〜20字 |
| created_by | text | FK → users.id | 作った人 |
| created_at | timestamptz | NOT NULL | |
| description | text | CHECK 1〜100字（null 可） | ミッションの説明（02-9 PR 6。招待の画面には出さない） |
| background | text | NOT NULL・既定 yard・CHECK yard/gym/park/city | 運動場の背景（画像は frontend/public/ground/{名前}.png。0022） |

### group_members（グループのメンバー）

| 列名 | 型 | 制約 | 説明 |
|------|-----|------|------|
| group_id | uuid | PK（複合）・FK → groups.id | |
| user_id | text | PK（複合）・FK → users.id・**UNIQUE** | UNIQUE により、1人が入れるグループは1つ |
| joined_at | timestamptz | NOT NULL | |

### invitations（招待）

| 列名 | 型 | 制約 | 説明 |
|------|-----|------|------|
| id | uuid | PK | |
| group_id | uuid | FK → groups.id・NOT NULL | |
| token_hash | text | NOT NULL・UNIQUE | 招待リンクの値の SHA-256（元の値は保存しない） |
| expires_at | timestamptz | NOT NULL | 作ってから7日 |
| created_by | text | FK → users.id | |
| created_at | timestamptz | NOT NULL | |
| revoked_at | timestamptz |  | 取り消したとき（既定は NULL） |

### exercises（種目）

| 列名 | 型 | 制約 | 説明 |
|------|-----|------|------|
| id | uuid | PK | 部位つきの一覧（約30種目）は、マイグレーションで固定の ID を入れる |
| name | text | NOT NULL | 1〜30字 |
| body_part | body_part | NOT NULL | ヒートマップの部位。種目ごとに1つ |
| created_by | text | FK → users.id | 自分で追加した種目の作者。**一覧の種目は NULL**。NULL でなければ、種目の一覧にはその人にだけ出る（記録した足跡には種目名がそのまま出る） |
| trial_weight_kg | numeric(4,1) |  | お試しの前回値の重量。**一覧の種目だけ**に入れ、自分で追加した種目は NULL |
| trial_reps | smallint |  | お試しの前回値の回数。`trial_weight_kg` と同時に入れる（片方だけは不可。CHECK 制約 `exercises_trial_pair_ck` で守る）。**記録としては保存しない**（features.md） |

#### 一覧の種目（30件。2026-10-30 に既存アプリの調査を踏まえて直した。部位・お試し値は本人が確認済み）

部位は `body_part`（仮置きの7つ）に合わせる。お試しの前回値は、初めて使う人が「前回」と並べられる軽めの値で、確定ではない。

**時間で測る種目（プランクなど）は入れない。** 記録は重量×回数だけで、時間の型を足すと設計・テスト・画面が増える（Strong・Hevy は種目の型を持つが、FitLog は持たない。「0kg×1回＝1分」のような読み替えもしない）。必要になったら、種目の型を足すときに入れる。

**何件にするか**: Hevy 400以上・Strong 200以上・JEFIT 1,400以上と比べて少ないが、どのアプリも「自分で足せる」を用意している。FitLog は「最初の1セットを60秒以内」が目標なので、選ぶ手間を増やさない約30件に絞り、足りない種目は自分で足す（features.md）。部位は7つのまま（Hevy は16項目。体の図 F-12 を作るときに、脚を前もも・裏もも・ふくらはぎに分けるかを決める）。

| 部位 | 種目（お試しの前回値） |
|------|------------------------|
| chest | ベンチプレス（20kg×10）／インクラインベンチプレス（20kg×10）／ダンベルプレス（8kg×10）／腕立て伏せ（0kg×10）／ダンベルフライ（5kg×10） |
| back | ラットプルダウン（20kg×10）／懸垂（0kg×5）／ベントオーバーロウ（15kg×10）／ダンベルロウ（8kg×10）／デッドリフト（30kg×8） |
| shoulders | ショルダープレス（8kg×10）／サイドレイズ（3kg×12）／フェイスプル（10kg×12） |
| arms | アームカール（5kg×12）／ハンマーカール（5kg×12）／トライセプスエクステンション（5kg×12）／ディップス（0kg×8） |
| abs | クランチ（0kg×15）／レッグレイズ（0kg×10）／バイシクルクランチ（0kg×20） |
| glutes | ヒップスラスト（20kg×10）／ブルガリアンスクワット（0kg×8）／グルートブリッジ（0kg×15） |
| legs | スクワット（20kg×10）／レッグプレス（40kg×10）／レッグエクステンション（20kg×12）／レッグカール（20kg×12）／ランジ（0kg×10）／ルーマニアンデッドリフト（20kg×10）／カーフレイズ（0kg×15） |

### records（記録）

| 列名 | 型 | 制約 | 説明 |
|------|-----|------|------|
| id | uuid | PK | 端末で作る UUID |
| user_id | text | FK → users.id・NOT NULL | |
| kind | record_kind | NOT NULL | `workout`（筋トレ）・`run`（ラン）・`rest`（休み） |
| recorded_at | timestamptz | NOT NULL | 端末の時刻。未来の時刻（5分より先）は 400 |
| local_date | date | NOT NULL | 日本時間の日付。サーバーが `recorded_at` から出す |
| late | boolean | NOT NULL・DEFAULT false | あとから記録（F-21）。`true` のとき、画面は時刻を出さず札を出す。動画は付けられない |
| copied_from_user_id | text | FK → users.id・NULL可 | メニューのコピー（F-24）。仲間のメニューをコピーして始めた筋トレだけ、コピー元の人の id。コピー元が抜けても消さない（画面は「仲間から」） |
| created_at | timestamptz | NOT NULL | サーバーが保存した時刻 |
| ended_at | timestamptz | NULL可 | 筋トレを「今日はここまで」で終えた時刻（N1）。**押した記録だけ**に入る（NULL＝まだ終えていない、または3時間で自動的に終わった）。自動で終わった分には入れない（定期実行を置かず、「記録中か」は読み出すときに `active` として計算するため）。移行 `0012_records_ended_at.sql` |
| note | text | NULL可・CHECK（NULL か 1〜200字） | ひとことメモ（F5）。持ち主だけが見る。空白だけは保存せず NULL にする。移行 `0016_records_note_rpe.sql` |
| rpe | smallint | NULL可・CHECK（NULL か 1〜10） | きつさ（RPE。F5）。持ち主だけが見る |

制約: `kind = 'rest'` のとき、同じ `user_id`・`local_date` の組は1件だけ（部分一意インデックス。休みは1日1件）。

### workout_sets（筋トレのセット）

| 列名 | 型 | 制約 | 説明 |
|------|-----|------|------|
| id | uuid | PK | 端末で作る UUID |
| record_id | uuid | FK → records.id・NOT NULL・ON DELETE CASCADE | `kind = 'workout'` の記録だけを指す（API で確かめる） |
| exercise_id | uuid | FK → exercises.id・NOT NULL | |
| set_no | smallint | NOT NULL | その種目の何セット目か（1〜99。CHECK 制約）。同じ `record_id`・`exercise_id` の中で一意 |
| weight_kg | numeric(4,1) | NOT NULL | 0〜500（0.5 刻み。CHECK 制約）。自重の種目は 0 |
| reps | smallint | NOT NULL | 1〜999（CHECK 制約） |
| created_at | timestamptz | NOT NULL | |

### run_details（ランの詳細）

| 列名 | 型 | 制約 | 説明 |
|------|-----|------|------|
| record_id | uuid | PK・FK → records.id・ON DELETE CASCADE | `kind = 'run'` の記録だけ |
| distance_m | integer | NOT NULL | 100〜200,000（0.1〜200km） |
| duration_s | integer | NOT NULL | 60〜86,400 |
| route | jsonb | CHECK（`type` が LineString・点の数が 2〜3,000） | GPX から作った間引き済みのルート（GeoJSON の LineString。点は [経度, 緯度]・小数6桁）。手入力は NULL。返すのは詳細だけ（一覧は重いので含めない） |
| gpx_s3_key | text |  | 元の GPX を S3 に置いたときのキー（置かなければ NULL） |

### videos（動画）

| 列名 | 型 | 制約 | 説明 |
|------|-----|------|------|
| id | uuid | PK | |
| record_id | uuid | FK → records.id・**UNIQUE**・ON DELETE CASCADE | 1記録に1本 |
| s3_key | text | NOT NULL | S3 のキー |
| content_type | text | NOT NULL | 撮影できた形式（`video/mp4` など） |
| size_bytes | integer | NOT NULL | 上限 10MB（10,485,760） |
| visible_until | timestamptz | NOT NULL | 仲間に見える期限。撮った時刻（記録の日時）の7日後（Issue #681。以前は記録の週の日曜 24:00 日本時間）。**本人は期限に関係なく見られる**。URL の発行のときに確かめる |
| created_at | timestamptz | NOT NULL | |

### reactions（スタンプ）

| 列名 | 型 | 制約 | 説明 |
|------|-----|------|------|
| id | uuid | PK | 端末で作る UUID |
| record_id | uuid | FK → records.id・NOT NULL・ON DELETE CASCADE | |
| user_id | text | FK → users.id・NOT NULL | |
| stamp_key | text | NOT NULL | 固定の数種類のキー（画面とコードの定数。DB には一覧を持たない） |
| created_at | timestamptz | NOT NULL | |

制約: `(record_id, user_id, stamp_key)` は一意（同じスタンプの二重付与を防ぐ）。

### comments（コメント）

| 列名 | 型 | 制約 | 説明 |
|------|-----|------|------|
| id | uuid | PK | 端末で作る UUID |
| record_id | uuid | FK → records.id・NOT NULL・ON DELETE CASCADE | |
| user_id | text | FK → users.id・NOT NULL | |
| body | text | NOT NULL・CHECK（1〜50字） | 定型文でも自由入力でも、本文をそのまま保存する |
| created_at | timestamptz | NOT NULL | |

自分のコメントは削除できる（物理削除）。

### routines（ルーティン。F3）

よくやるメニューの保存。自分の筋トレの記録1件から、種目と回数・重さを写して作る（記録とはつながない。元の記録を消してもルーティンは残る）。

| 列名 | 型 | 制約 | 説明 |
|------|-----|------|------|
| id | uuid | PK・DEFAULT gen_random_uuid() | サーバーで作る（保存は電波があるときだけ。送信待ちには積まない） |
| user_id | text | FK → users.id・NOT NULL・ON DELETE CASCADE | 持ち主。退会（F2）で一緒に消える |
| name | text | NOT NULL・CHECK（1〜20字） | 前後の空白は API が除く |
| created_at | timestamptz | NOT NULL | 一覧はこの昇順（保存した順） |

制約: `(user_id, lower(name))` は一意（同じ人の中で同じ名前は不可。大文字小文字は区別しない）。1人5件まで（DB では数えない。API が持ち主の `users` の行を `FOR UPDATE` でロックしてから数える。同時押しで6件になるのを防ぐ）。

### routine_sets（ルーティンの中身。F3）

| 列名 | 型 | 制約 | 説明 |
|------|-----|------|------|
| routine_id | uuid | PK・FK → routines.id・ON DELETE CASCADE | ルーティンを消すと一緒に消える |
| exercise_id | uuid | PK・FK → exercises.id | 種目は消させない（NO ACTION）。名前・部位は exercises から引く |
| set_no | smallint | PK・CHECK（1〜99） | 種目ごとに1から振り直す（途中のセットを消した記録でも 1,2,3…） |
| position | smallint | NOT NULL・CHECK（1〜99） | 種目の並び。元の記録で最初にセットを足した順 |
| weight_kg | numeric(4,1) | NOT NULL・CHECK（workout_sets と同じ） | |
| reps | smallint | NOT NULL・CHECK（1〜999） | |

主キーは3列の組（複合主キー）。重量・回数は、ルーティン・種目・セット番号の3つがそろって初めて決まる。

---

## 3. 列挙値（Enum）の定義

| 名前 | 値 | 説明 |
|------|-----|------|
| record_kind | workout / run / rest | 記録の種類 |
| body_part | chest / back / shoulders / arms / abs / glutes / legs | ヒートマップの部位。**7つは仮置き**で、体の図（F-12）の領域に合わせて実装のときに増減する。増減したときは本書を直す |

スタンプのキーと定型コメントは、DB の列挙値にせずコードの定数にする（増やすたびにマイグレーションを要さないため）。

---

## 4. インデックス設計

| テーブル | インデックス | 使うところ |
|----------|-------------|-----------|
| records | `(user_id, local_date DESC)` | 7マス・月のカレンダー・おかえりの判定 |
| records | `(user_id, recorded_at DESC)` | 自分の記録の一覧（段階的に読み込む） |
| records | UNIQUE `(user_id, local_date)` WHERE `kind = 'rest'` | 休みは1日1件 |
| workout_sets | UNIQUE `(record_id, exercise_id, set_no)` | 同じセット番号の二重登録を防ぐ |
| workout_sets | `(exercise_id, record_id)` | 前回の取得（ゴースト）・自己ベストの判定 |
| group_members | UNIQUE `(user_id)`・`(group_id)` | 1人1グループ・グループのメンバー一覧 |
| invitations | UNIQUE `(token_hash)`・`(group_id)` | 招待リンクの検索 |
| reactions | UNIQUE `(record_id, user_id, stamp_key)` | 二重付与の防止・記録ごとの一覧 |
| comments | `(record_id, created_at)` | 記録ごとのコメント一覧・足跡のコメント数 |
| exercises | `(created_by)` | 自分が追加した種目の一覧 |
| exercises | UNIQUE `(created_by, lower(name))` | 自分が追加した種目の同名の防止（大文字小文字は区別しない）。ゴースト対戦の前回値が割れないようにするため |
| exercises | UNIQUE `(lower(name))` WHERE `created_by IS NULL` | 一覧の種目の同名の防止。**一覧の種目と同じ名前を自分で追加することは、API 側で確かめて 409 にする**（索引だけでは別の行どうしを比べられない） |

「前回の取得」のクエリ（同じ種目の直近の記録のセット）は、`records(user_id, recorded_at DESC)` と `workout_sets(exercise_id, record_id)` を使う。件数が増えて遅くなったら、実行計画（`EXPLAIN`）を見て直す。

---

## 5. マイグレーション

Drizzle（`drizzle-kit generate` → `migrate`）で管理する。順序は次のとおり（`backend/drizzle/` のファイル名の番号は、実装した順に付く。下の「順」とは別）。

| 順 | 内容 |
|----|------|
| 1 | better-auth の表（users・sessions・accounts・verifications）。`users` に `avatar` を足す |
| 2 | groups・group_members・invitations |
| 3 | body_part・exercises（`0002_exercises.sql`）と、一覧の種目30件・お試しの前回値の投入（`0003_seed_exercises.sql`。固定の ID `00000000-0000-4000-8000-0000000000NN`（NN は一覧の順の 01〜30）。種目を直すときは、この行を書き換えず新しいマイグレーションを足す） |
| 4 | record_kind・records（`0004_records.sql`。2026-11-01）・workout_sets（`0005_workout_sets.sql`。2026-11-02）・run_details（`0006_run_details.sql`）・route（`0008_run_details_route.sql`。2026-11-04） |
| 5 | reactions・comments（`0007_reactions_comments.sql`。2026-11-03）。`user_id` は `users.id` を参照する（当初は CASCADE なし。退会（F2-b）で 0015 が ON DELETE CASCADE に直した）。記録を消すと `record_id` の CASCADE で一緒に消える |
| 6 | videos |
| 7 | routines・routine_sets（`0014_routines.sql`。2026-11-17。F3） |
| 8 | 退会（F2-b）のための外部キーの削除規則（`0015_account_delete_cascade.sql`。2026-11-17）。`records.user_id`・`reactions.user_id`・`comments.user_id`・`exercises.created_by` を **CASCADE**、`groups.created_by`・`invitations.created_by`・`records.copied_from_user_id` を **SET NULL** に直した。消す順番はアプリ（`account-deletion.ts`）が守り、DB の規則はその安全網 |
| 9 | records に note・rpe（`0016_records_note_rpe.sql`。2026-11-18。F5）。記録ごとに1つ（セットごとにしない。本人の決定） |

テストでは、マイグレーションを空の DB に最初から流して通ること、2回流しても壊れないことを確かめる。
