# 設計書（API・システム構成）

## FitLog

システム構成・認証・API エンドポイント・エラーレスポンス・セキュリティ設計を定義する。
使う技術と選定理由は [tech-stack.md](./tech-stack.md)、テーブルは [database-design.md](./database-design.md)、機能の受け入れ条件は [features.md](./features.md) を正とする。AWS の構成の詳細は [infrastructure.md](./infrastructure.md) に書き、本書には書き写さない。

> **書き方:** 画面用の型は、本書の API を `@nestjs/swagger` で OpenAPI にしたものから orval で生成する。**画面用の型（DTO）の名前に `Record` を使わない**（TypeScript の組み込みの型とぶつかる）。記録は `TrainingRecord` とする。

---

## 1. システム構成

```mermaid
flowchart LR
    B[スマホのブラウザ<br/>Next.js 静的書き出し]
    CF[CloudFront<br/>同じサイトに見せる]
    S3A[(S3<br/>画面のファイル・地図 PMTiles)]
    L[Lambda<br/>NestJS API]
    DB[(Neon<br/>PostgreSQL)]
    S3B[(S3<br/>動画・GPX)]
    B -->|"/ "| CF
    B -->|"/api/*"| CF
    CF -->|画面| S3A
    CF -->|"/api/*"| L
    L --> DB
    B -.->|署名付き URL で直接| S3B
    L -.->|URL を発行| B
```

- 画面と API は**同じサイト**（CloudFront の下の `/api/*`）に置く。Cookie が同じサイトのものとして送られ、API には CORS の設定が要らない（動画・GPX を置く S3 側は、ブラウザから直接送るので CORS が要る。[infrastructure.md](./infrastructure.md) を参照）
- 動画と GPX は、ブラウザが S3 へ**直接**置く（API は署名付き URL を発行するだけ）。変換サーバーは置かない
- 地図のファイル（PMTiles）は S3 + CloudFront から配り、ブラウザが直接読む（Lambda を通さない）

---

## 2. 認証方式

better-auth（Drizzle アダプター）＋ Cookie セッション。

| 項目 | 内容 |
|------|------|
| ログイン | メールアドレス + パスワード。成功すると、`HttpOnly`・`Secure`・`SameSite=Lax` の Cookie でセッションを発行する |
| 認証の API | better-auth が提供する `/api/auth/*`（登録・ログイン・ログアウト・セッションの確認）をそのまま使う。版は better-auth 1.7.14・連携部品（`@thallesp/nestjs-better-auth`）2.8.0 で固定。確かめたパス: `POST /api/auth/sign-up/email`（表示名・メール・パスワード。成功すると、そのままログイン済み）・`POST /api/auth/sign-in/email`・`POST /api/auth/sign-out`・`GET /api/auth/get-session`。画面の側は `better-auth/react` の `authClient` を通して呼ぶ |
| 保護された API | `/api/auth/*`・`GET /invitations/{token}`・`GET /health` 以外はすべて、ログイン済みであることを確かめる（共通のガード）。していなければ 401 |
| ログイン不要の例外 | `GET /invitations/{token}` だけ。招待リンクを開いた未登録の人に「どのグループに招かれたか」を見せるため。返すのは**グループ名と今の人数だけ**（メンバーの名前・記録は返さない）。リンクの値は推測できない乱数で7日の期限があるので、見えるものを絞れば足りる（判断ログ 01-7） |
| 登録時のメール確認 | **送らない**。最大5人・招待リンクを持つ人しか入れないため。代わりにパスワードの再設定は作らない（[要件定義書の「やらない」](./requirements.md)） |
| 別のサイトからの書き込み（CSRF） | `/api/auth/*` は better-auth の Origin 検査（知らない送信元は 403。`advanced.disableOriginCheck: false` を明示。既定ではテスト環境で検査が飛ぶため）。それ以外の API は `SameSite=Lax` の Cookie が、別のサイトからの POST・PATCH・DELETE に付かないことで守る。連携部品 2.8.0 に Nest 側の Origin 検査の設定は無い。02-2 で書き込み API が増えたら、共通の Origin 検査を足すか判断する |
| 登録済みメールの探られやすさ・総当たり | 登録時は「このメールアドレスは登録済み」と画面に出す（どのメールが登録済みか分かる）。**最大5人・招待リンクを持つ人しか登録しない設計なので、許容する**（ログインの失敗は「メールかパスワードが違う」と分けない）。総当たりへの回数制限は better-auth の既定（本番で有効）に任せるが、**この制限は Lambda の中のメモリに持つため、インスタンスが複数になると効きが弱くなる**（推測。02-1 ③b の公開スパイクで、複数同時に動くときの挙動を確かめる）。効かなければ、保存先を DB にするか、CloudFront 側の制限を検討する |
| 他人のデータ | 記録・スタンプ・コメント・動画は、**同じグループのメンバーか**を毎回確かめる（6章） |

---

## 3. API エンドポイント一覧

前提: パスの先頭は `/api`。リクエストとレスポンスは JSON。日時は ISO 8601（UTC）で送り、日付（`localDate`）は `YYYY-MM-DD`（日本時間の日付）。ID は UUID。
「冪等（べきとう）」は、同じリクエストを2回送っても結果が1回分と同じこと（F-30 の再送のため、作成系はすべて冪等にする）。

### ユーザー

| メソッド | パス | 説明 | 備考 |
|----------|------|------|------|
| GET | `/me` | 自分のユーザー情報（名前・キャラの設定・入っているグループ） | |
| PATCH | `/me` | 名前・キャラの設定（`avatar`）を変更する | F-32（名前は better-auth の `/update-user`。キャラは下の `/avatar`） |
| GET | `/avatar` | 自分のキャラの設定（`body`・`hair`・`hairColor`・`shirtColor`・`pantsColor`・`accessory`） | F-32（D6 PR-3）。小物の無い古い行は `accessory: none` にそろえて返す |
| PUT | `/avatar` | 自分のキャラの設定を保存する（置き換え） | F-32（D6 PR-3）。6項目とも決まった値のどれか（`accessory` だけ省略可＝none）。選べない値は 400 `VALIDATION_ERROR`。仲間のキャラは仲間の API（グループ・フィード・通知）の `avatar` に入る |

### グループ（F-02）

| メソッド | パス | 説明 | 備考 |
|----------|------|------|------|
| POST | `/groups` | グループを作る | すでにグループにいると 409 |
| GET | `/groups/current` | 今のグループとメンバー（名前・キャラの設定・今日のようす）を返す。ミッションの説明と運動場の背景も入る | グループにいなければ 404。`members[].today` は workout・run・rest・none（今日の日本時間の記録から。両方ある日は workout）。`events`（02-9 PR 7b）は直近14日の出来事で、`kind`（joined＝仲間が加わった・mission＝ミッションが直された）・`at`・`actorId`・`actorName`（退会していれば null）。新しい順・最大5件・グループを作った人の参加は入らない。`groups.mission_changed_at/by`（0023）に最後に直した時刻と人を持つ |
| PATCH | `/groups/current` | ミッション（名前・説明・背景）を直す。メンバー全員が直せる | 送った項目だけ直る（直した時刻と人を `groups.mission_changed_at/by` に残す）。説明は空文字か null で消える。名前 1〜20字・説明 100字まで・背景は yard/gym/park/city。入っていなければ 404 |
| POST | `/groups/current/invitations` | 招待リンクを作る | リンクの値は**このレスポンスの1回だけ**返す |
| GET | `/invitations/{token}` | 招待の内容（グループ名・今の人数）を見る | **ログイン不要**（2章）。期限切れ 410・取り消し済み 404 |
| POST | `/invitations/{token}/accept` | 参加する | 満員 409・すでに別のグループ 409・期限切れ 410 |
| DELETE | `/groups/current/invitations/{id}` | 招待リンクを取り消す（`revoked_at` に時刻を入れる。行は消さない） | 自分のグループの招待だけ。すでに取り消し済みでも 204（冪等）。`id` は招待を作ったレスポンスで返す |
| DELETE | `/groups/current/members/me` | グループを出る | |

### 種目（F-03）

| メソッド | パス | 説明 | 備考 |
|----------|------|------|------|
| GET | `/exercises` | 一覧の種目＋自分が追加した種目 | |
| POST | `/exercises` | 自分用の種目を追加する（`name`・`bodyPart`） | 同じ名前（大文字小文字は区別しない）は 409。一覧の種目と同じ名前も 409 |
| GET | `/exercises/{id}/previous` | **前回**（同じ種目の直近の記録）のセットと、自己ベストを返す（ゴースト・F-05・F-06）。`?friendId=`（同じグループの仲間の userId）を付けると、その人の前回を返す（F-16。自己ベストは null。同じグループでない・自分・無い id は 404 `FRIEND_NOT_FOUND`。自作の種目は仲間の同じ名前の種目と突き合わせる）。`?before=`（ISO 8601）を付けると、その時刻より前の記録だけを見る（記録中の自分の記録を前回にしないため、画面は今の記録の時刻を渡す） | 前回がなければ `previous: null`。種目が無い・他の人の種目は 404 `EXERCISE_NOT_FOUND`。`before` が日時でなければ 400 |

### 記録（F-03・F-04・F-08・F-14）

| メソッド | パス | 説明 | 備考 |
|----------|------|------|------|
| POST | `/records` | 記録を作る（`id`・`kind`・`recordedAt`。`kind=run` なら `run: { distanceM, durationS }` も必須。距離 100〜200000 m・時間 60〜86400 秒の整数。run を他の kind に付けると 400。記録と詳細は同じトランザクションで入れ、再送の応答には1回目の `run` が入る。GPX を取り込んだランは `run.route`（GeoJSON の LineString・点は [経度, 緯度]・2〜3000 点）も送れる。3001 点・LineString でない・範囲外の座標は 400。`route` を返すのは詳細 `GET /records/{id}` だけで、作成の応答と一覧には入れない） | **冪等**。休みは同じ日に2回でも1件。任意の `late: true`（あとから記録。F-21）を付けると、応答・一覧・詳細・足跡に `late:true` が付く（`false` は付けないのと同じ。休みに `true` は 400）。動画の署名付き URL は late の記録には発行せず 409 `RECORD_LATE`。任意の `copiedFromUserId`（メニューのコピー。F-24）は筋トレだけ（他は 409）、同じグループの仲間だけ（404 `FRIEND_NOT_FOUND`）。応答・一覧・詳細に `copiedFrom: { name }`（コピー元が今も同じグループなら名前、抜けていれば null）が付く。詳細の各種目に `bodyPart` も入る |
| POST | `/records/{id}/sets` | 筋トレのセットを足す（`id`・`exerciseId`・`setNo`・`weightKg`・`reps`） | **冪等**。再送のとき、記録の作成を先に送る（送信待ちは作った順に送る） |
| POST | `/records/{id}/end` | 筋トレを「今日はここまで」で終える（N1） | **冪等**。押した時刻を `endedAt` に1回だけ入れ、2回目以降は1回目の時刻のまま 200。他の人の記録・無い記録・UUID でない id は同じ 404 `RECORD_NOT_FOUND`、筋トレでない記録は 409 `RECORD_KIND_MISMATCH`。**電波があるときだけの操作**（画面は再送の設定を持たない） |
| PATCH | `/records/{id}/memo` | 記録にメモ・きつさ（RPE）を書く（F5） | 本文 `{note?, rpe?}`。**送った項目だけ**変え、`null` で消す。メモは 200 字まで（前後の空白は除き、空白だけなら消す）・きつさは 1〜10 の整数。どちらも無い・範囲外は 400 `VALIDATION_ERROR`。他の人の記録・無い id は 404 `RECORD_NOT_FOUND`。応答は保存後の `{note, rpe}`（無ければ null）。**持ち主の詳細 `GET /records/{id}` にだけ** `note`・`rpe` が付き、仲間には返さない |
| DELETE | `/records/{id}/sets/{setId}` | セットを消す（取り消し） | 自分のだけ。成功は 204。他の人の記録・無い記録は 404 `RECORD_NOT_FOUND`、その記録にセットが無い（別の記録のセット・もう消した）は 404 `SET_NOT_FOUND`。**二重削除は 2回目が 404**（7章） |
| DELETE | `/records/{id}` | 記録を消す | 自分のだけ。成功は 204。セット・ランの詳細は `ON DELETE CASCADE` で一緒に消える。他の人の記録・無い id・もう消した記録は、どれも同じ 404 `RECORD_NOT_FOUND`（7章） |
| GET | `/records` | 自分の記録の一覧（新しい順・`cursor`・`limit` 既定 20・最大 100。`kind` で絞れる） | 段階的に読み込む。応答は `{ items, nextCursor }`（最後のページの `nextCursor` は `null`）。筋トレの記録は、種目ごとのセットを含めて返す（今日のメニューを画面が作る材料。`kind=workout&limit=1`）。`limit`・`kind`・`cursor` が正しくなければ 400 `VALIDATION_ERROR`。4章に応答例 |
| GET | `/records/{id}` | 記録の詳細（セット・ラン。動画の有無は動画の PR で足す） | 自分か同じグループの人のだけ。別のグループ・グループに入っていない人・無い id は、どれも同じ 404 `RECORD_NOT_FOUND`（存在を教えない）。応答の形は一覧の1件と同じ。持ち主本人が開いたルート付きのランには、ひとつ前のルート付きランを `previousRun: { recordId, recordedAt, distanceM, durationS, route }` で添える（地図ゴースト F-17。仲間が開いたとき・前回が無いときは付かない） |
| POST | `/records/{id}/gpx` | GPX の元ファイルを置く署名付き URL（**POST 形式**。動画と同じ）を発行する | ルートの読み取りは画面側。上限 5MB（5,242,880 バイト）を署名の条件に入れる |

### 7マス・足跡・集計（F-07・F-09・F-12）

| メソッド | パス | 説明 | 備考 |
|----------|------|------|------|
| GET | `/week?date=YYYY-MM-DD` | その日を含む週の、自分の7マス。応答は `{ weekStart, days: [{ date, status }] × 7 }`（月曜から日曜の順。`status` は `rec`・`rest`・`none`） | 週は月曜〜日曜（日本時間）。同じ日に記録と休みがあれば `rec`。`date` が実在する日付でない・無いときは 400 |
| GET | `/feed?weekStart=YYYY-MM-DD&cursor=` | 同じグループの足跡（新しい順・20件ずつ）と、その週の合計 | `weekStart` は**任意**（D7-6）。付けるとその日を含む週（月曜〜日曜）の足跡と合計を返す（水曜を渡しても月曜に直す）。**付けなければ足跡は同じグループの全期間（新しい順・cursor で続き）で、合計と応答の `weekStart` は今週（日本時間）**。応答は `{ weekStart, items, nextCursor, totals }`。`items` の1件は `id`・`kind`・`recordedAt`・`localDate`・`author`（`id`・`name`・`avatar`）・`exerciseNames`（筋トレの種目名。重複なし）・`run`（ランだけ）・`stamps`（付いたものだけ。`stampKey`・`count`・`mine`＝自分のスタンプの id か `null`・`by`＝押した人の `{ id, name }`。押した順・自分も入る。A04-2）・`commentCount`・`isNew`（新着のときだけ `true`。下の `/feed/unread` と同じ基準で、仲間の新しい記録と、仲間の新しいスタンプ・コメントが付いた自分の記録）。`totals` は `recordedUserCount`（筋トレかランを記録した人。休みだけの人は数えない）・`totalVolumeKg`・`totalDistanceM`（ページに関係なく週全体）。**自分の記録も含む**。グループに入っていなければ 200 で `items` は空・`totals` は 0。`weekStart` が付いていて日付でない・`cursor` が壊れていれば 400 |
| GET | `/feed/unread` | 仲間タブに新着があるか（F4。下のタブの点） | 応答は `{ hasNew, latestFriendRecord? }`。`latestFriendRecord`（`id`・`kind`・`authorName`・`createdAt`）は同じグループの**自分以外の人のいちばん新しい記録**（見たかどうかに関係なく。仲間の記録が無ければ付かない）。画面が1分ごとの取り直しで「基準より新しい記録が来たか」を見て、右下に約4秒の知らせを出す（設定の「仲間が記録したとき」でオフ・扇を開いている間は出さない。02-9 PR 7b）。基準は `users.feed_seen_at`（一度も見ていなければ登録した時刻）。新着＝①同じグループの**自分以外の人**の記録で基準より後に作られたもの（`created_at` で見る。前の週の日付であとから記録したものも入る）②**自分の記録**に自分以外の人が基準より後に付けたスタンプ・コメント。週は区切らない。グループに入っていなければ（②が無い限り）`false` |
| POST | `/feed/seen` | 仲間タブを見た（F4） | `users.feed_seen_at` を今（DB の `now()`）にする。204。何度呼んでもよい。`GET /feed` を読んだだけでは進まない（画面が最初のページを読めたときに1回送る） |
| GET | `/notifications` | 通知の一覧と未読の数（D7-3。右上のベル・S-37） | 応答は `{ unreadCount, items }`。`items` は新しい順・直近30日・最大30件で、自分が今のグループに入ったあとのものだけ。1件は `id`（`種類:元の行の id`）・`kind`（`stamp`＝スタンプをもらった／`comment`＝コメントをもらった／`friend_record`＝仲間が記録した／`friend_joined`＝仲間が加わった）・`at`・`unread`・`actor`（`id`・`name`・`avatar`。自分以外の・同じグループの人）・`recordId`・`recordKind`（`friend_joined` は `null`）・`stampKey`（`stamp` のときだけ）。専用の表は持たず、`reactions`・`comments`・`records`・`group_members` からその場で組み立てる。基準は `users.notifications_seen_at`（一度も開いていなければ登録した時刻）。グループに入っていなければ 200 で `items` は空 |
| POST | `/notifications/seen` | 通知を見た（D7-3） | `users.notifications_seen_at` を今にする。何度呼んでもよい。204 |
| GET | `/me/heatmap?weekStart=YYYY-MM-DD` | その週の部位ごとのセット数 | F-12 |
| GET | `/me/stats?date=YYYY-MM-DD` | 記録をくわしく。応答は `{ today, calendar: [{ date, status }] × 365, week・month・year: { activeDays, restDays, totalWeightKg, runDistanceM }（month は `month` も持つ。週＝今週の月曜〜今日・月＝1日〜今日・年＝calendar と同じ365日。画面の週・月・年の切替に合わせて見せる。A08-5）, weekly: [{ weekStart, totalWeightKg, runDistanceM }] × 12, stamps: [{ key, earned }] × 13 }`。`date` は今日（日本時間）。自分の記録だけを全期間から日ごとにまとめる（共通の関数 `common/stats.ts`）。不正な `date` は 400 | F-20・F-22・F-26・F-27・F-29 |

### スタンプ・コメント（F-10）

| メソッド | パス | 説明 | 備考 |
|----------|------|------|------|
| GET | `/records/{id}/comments` | その記録のコメント一覧。応答は `{ items: [{ id, recordId, body, createdAt, author }] }` | 古い順（`createdAt` の昇順・同時刻は `id` の昇順）・全件（仲間は最大5人なのでページ分けしない）。自分のコメントも入る。コメントが無ければ `items: []`。見られない記録（無い・別グループ・UUID でない）は 404 `RECORD_NOT_FOUND`（無い記録と同じ応答） |
| GET | `/records/{id}/reactions` | その記録のスタンプの集計。応答は `{ items: [{ stampKey, count, mine, by }] }`（足跡 `/feed` の `stamps` と同じ形。`by` は押した人 `{ id, name }` の配列・押した順） | 付いたものだけ、スタンプの一覧の順。`mine` は自分が付けたスタンプの `id`（外すとき `DELETE` へ渡す。付けていなければ `null`）。スタンプが無ければ `items: []`。見られない記録は 404 `RECORD_NOT_FOUND` |
| POST | `/records/{id}/reactions` | スタンプを付ける（`id`・`stampKey`）。応答は `{ id, recordId, stampKey }` | **冪等**。同じ `id` の再送も、同じスタンプの別 `id` での二重付与も 200 で、付いているスタンプ（1回目の `id`）を返し1件のまま。`stampKey` は `nice`・`fire`・`clap`・`smile`・`strong`・`congrats`・`respect`・`together`（筋トレ・ラン・投稿用）と `rest_slow`・`rest_again`・`rest_night`・`rest_tea`（休み用）だけで、ほかは 400。種類に合わないもの（休みに通常のスタンプ・筋トレ／ランに休み用）は 409 `RECORD_KIND_MISMATCH`。**自分の記録には付けられず 403 `FORBIDDEN`**（U11。スタンプは仲間からもらうもの）。見られない記録は 404 `RECORD_NOT_FOUND`、他の人のスタンプと同じ `id` は 404 `REACTION_NOT_FOUND` |
| DELETE | `/records/{id}/reactions/{reactionId}` | 自分のスタンプを外す | 成功は 204。見られない記録は 404 `RECORD_NOT_FOUND`、その記録に無い・もう外した（二重削除）は 404 `REACTION_NOT_FOUND`、他の人のは 403 `FORBIDDEN` |
| POST | `/records/{id}/comments` | コメントを付ける（`id`・`body` 1〜50字）。応答は `{ id, recordId, body, createdAt, author }` | **冪等**（同じ `id` の再送は 200 で1回目の内容）。空白だけは 400。見られない記録は 404 `RECORD_NOT_FOUND`、他の人のコメントと同じ `id` は 404 `COMMENT_NOT_FOUND`。本文はそのまま保存する |
| DELETE | `/comments/{id}` | 自分のコメントを消す | 成功は 204。他の人のは 403 `FORBIDDEN`（記録の持ち主でも）。無い・もう消した・見られない記録のコメントは 404 `COMMENT_NOT_FOUND` |

### 動画（F-13）

| メソッド | パス | 説明 | 備考 |
|----------|------|------|------|
| POST | `/records/{id}/video` | 動画を置く署名付き URL（POST 形式）を発行し、`videos` の行を作る | 自分の筋トレの記録だけ（筋トレでなければ 409 `RECORD_KIND_MISMATCH`・他人の記録は 404）。本文は `{ contentType, sizeBytes }`（画面の申告。形式は `video/mp4`・`video/webm`、大きさは 1〜10,485,760 バイト）。**署名の条件は、大きさが申告値ちょうど・形式とキーが完全一致**（S3 が申告と違うものを受け付けない）。キーは `videos/{記録の id}`。1記録に1本で、**置くのに失敗したやり直しは同じ記録にもう一度呼ぶ**（行は1つのまま申告を更新し、同じキーで署名し直す。初回 201・再発行 200）。応答は `{ id, upload: { url, fields }, expiresInSeconds, visibleUntil }` |
| GET | `/videos/{id}/url` | 動画を見る署名付き URL を発行する | **本人はいつでも**。**仲間は `visible_until` の前だけ**（過ぎていれば 403 `FORBIDDEN`）で、**直近7日に自分の動画が1本以上あるときだけ**（なければ 403 `VIDEO_LOCKED`。自分の動画の `visible_until`（撮った時刻＋7日）がまだ来ていないものがあるかで判定）。別のグループの人・グループに入っていない人・無い id は 404 `VIDEO_NOT_FOUND`（存在を教えない）。置き場（環境変数 `VIDEO_BUCKET`）が未設定の環境では、署名を頼む両方の API が 503 `VIDEO_STORAGE_UNAVAILABLE` |
| GET | `/videos/week` | 直近7日の動画の一覧（メディアタブ。台帳 A14-2。URL の名前は `week` のまま） | 同じグループの人（自分を含む）の、`visible_until` がまだ来ていない動画だけ（新しい順・最大100件）。見える範囲は `/videos/{id}/url` と同じ共通関数。**`unlocked`**（自分が直近7日に1本以上撮ったか）と各項目の **`mine`**・記録の種類 **`kind`**（全画面のスタンプの出し分けに使う。追加のみ）を返す。`unlocked=false` のとき `mine=false` の動画は見られない（画面はぼかして「1本撮ると見られます」を出す。URL を取ると 403 `VIDEO_LOCKED`）。URL はこの API に入れない（条件は `/videos/{id}/url` だけが守る）。グループに入っていなければ自分の分だけ |
| GET | `/videos/mine` | 自分の過去の動画の一覧（「自分」タブのグリッド。台帳 A14-2） | 自分の動画だけ・**条件なし**（直近7日に撮っていなくても・期限が過ぎていても）。新しい順・20件ずつ（`cursor` は足跡と同じ）。壊れた `cursor` は 400 `VALIDATION_ERROR` |
| GET | `/routines` | 自分のルーティンの一覧（F3） | 応答は `{ items, max }`。保存した順。各ルーティンは種目ごとのセット（種目名・部位つき） |
| POST | `/routines` | ルーティンを保存する（F3） | 本文は `{ name, recordId }`。自分の筋トレの記録1件から写す。201。名前が1〜20字でない 400 `VALIDATION_ERROR`／他の人・無い記録 404 `RECORD_NOT_FOUND`／筋トレでない 409 `RECORD_KIND_MISMATCH`／セットが無い 409 `ROUTINE_EMPTY`／もう5つある 409 `ROUTINE_LIMIT`／同じ名前 409 `ROUTINE_NAME_TAKEN` |
| DELETE | `/routines/{id}` | 自分のルーティンを消す（F3） | 204。他の人の・無い・もう消した 404 `ROUTINE_NOT_FOUND`（存在を教えない）。元の記録は消えない |

### その他

| メソッド | パス | 説明 |
|----------|------|------|
| GET | `/health` | 生きているかの確認（DB には触れない）。認証不要。外部の死活監視はこれだけに向ける |
| GET | `/health/db` | DB まで届くかの確認（`select 1`）。届かなければ 503 `DB_UNAVAILABLE`。**02-1 ③ の共通ガードと一緒にログイン必須にする**（誰でも叩けると、Neon が止まらず月の計算時間を使い切る恐れがある。0.25 CU で常時起きていると約182時間/月で、無料枠は100時間） |

---

## 4. レスポンス例

### GET /api/exercises/{id}/previous（前回の取得）

```json
{
  "previous": {
    "recordedAt": "2026-10-25T09:12:00.000Z",
    "sets": [
      { "setNo": 1, "weightKg": 40, "reps": 10 },
      { "setNo": 2, "weightKg": 40, "reps": 10 },
      { "setNo": 3, "weightKg": 40, "reps": 8 }
    ]
  },
  "personalBest": { "weightKg": 45, "reps": 8, "volume": 360 }
}
```

前回がなければ `"previous": null`。

### POST /api/records/{id}/sets（セットを足す）

```json
{ "id": "5f0e…", "exerciseId": "b1d2…", "setNo": 2, "weightKg": 40, "reps": 11 }
```

レスポンス（201。同じ ID の2回目は 200 で同じ内容）:

```json
{
  "id": "5f0e…",
  "setNo": 2,
  "weightKg": 40,
  "reps": 11,
  "result": "up",
  "isPersonalBest": false
}
```

`result` は `up`（前回超え）・`same`・`down`。前回の同じセット番号と比べる（前回にその番号が無ければ前回の最後のセット）。**前回がなければ `null`**。**`down` は「負け」と表示せず、責めない言い方にする**（F-05）。

`isPersonalBest` は、その種目で「このセットより前」の過去最大の重量×回数を超えたとき true（同じは false・初めての記録は false）。「前」は、別の記録なら `recorded_at` が自分の記録より前、同じ記録ならセット番号が小さいもの。自分自身を数えないので、同じ `id` の再送でも `result`・`isPersonalBest` は1回目と同じになる。

### GET /api/records（記録の一覧）と GET /api/records/{id}（詳細）

詳細 `GET /api/records/{id}` だけ、動画があるとき `videoId`（uuid）が付く（見るときは `GET /videos/{videoId}/url`。一覧には付けない）。足跡 `GET /api/feed` の項目には、動画があるときだけ `hasVideo: true`（A06-4）・`videoId`・`videoVisibleUntil`（仲間が見られる期限。カードの動画の枠用。D7-6）が付く（URL は付けない。見るときは `GET /videos/{videoId}/url`）。動画の行は署名付き POST を発行するときに作るので、S3 への送信が失敗した記録にも `videoId` は付く。画面は再生に失敗したら「再生できませんでした」とだけ出す。

`GET /api/records?kind=workout&limit=1` の応答（一覧。詳細は `items` の1件と同じ形）:

```json
{
  "items": [
    {
      "id": "c3a1…",
      "kind": "workout",
      "recordedAt": "2026-10-26T03:00:00.000Z",
      "localDate": "2026-10-26",
      "exercises": [
        {
          "exerciseId": "b1d2…",
          "name": "ベンチプレス",
          "sets": [
            { "id": "5f0e…", "setNo": 1, "weightKg": 40, "reps": 10 },
            { "id": "6a11…", "setNo": 2, "weightKg": 40, "reps": 11 }
          ]
        }
      ]
    }
  ],
  "nextCursor": "eyJ0IjoxNzYxNDQ…"
}
```

- `exercises` は**筋トレだけ**に付く（セットが無ければ `[]`）。ランは `run: { distanceM, durationS }`（詳細だけ GPX のルート `route` も付く）、休みはどちらも付かない。種目は最初にセットを足した順、セットはセット番号の昇順。セットには `result`・`isPersonalBest` を付けない（その場で記録するときに使うもの）
- 並びは `recordedAt` の降順、同じ時刻は `id` の降順。`nextCursor` は「最後に読んだ1件の（時刻, id）」で、中身は見ずにそのまま次の `cursor` に渡す。件数の数え直しや順番の入れ替えで、読んでいる間に記録が増えても重複・抜けが出ない（offset にしない理由）

---

## 5. エラーレスポンス形式

NestJS の例外フィルターで、すべてのエラーを次の形にそろえる。

```json
{
  "statusCode": 409,
  "code": "GROUP_FULL",
  "message": "このグループは満員です",
  "details": null
}
```

| 項目 | 内容 |
|------|------|
| statusCode | HTTP ステータス |
| code | 機械が読む短い文字列（`GROUP_FULL`・`ALREADY_IN_GROUP`・`INVITATION_EXPIRED`・`EXERCISE_ALREADY_EXISTS`・`VALIDATION_ERROR` など。入力エラーは 400 `VALIDATION_ERROR`） |
| message | 画面に出せる日本語の文言。**内部の事情（SQL・スタックトレース・パス）を入れない** |
| details | 入力エラーのとき、項目ごとの理由の配列。それ以外は `null` |

### HTTP ステータスコード一覧

| コード | 意味 | 使う場面 |
|--------|------|----------|
| 200 | 成功 | 取得・更新・冪等な作成の2回目 |
| 201 | 作成した | 作成の1回目 |
| 204 | 成功（本文なし） | 削除 |
| 400 | 入力が正しくない | 範囲の外・形式の違い・未来の時刻・51字のコメント |
| 401 | ログインしていない | セッションなし・期限切れ（F-30: 送信待ちは捨てない） |
| 403 | 権限がない | 他人のコメント・スタンプを消す（`FORBIDDEN`）・見られる期限を過ぎた動画 |
| 404 | 見つからない | 存在しない ID。**他グループの記録も 404 を返す**（存在を教えない） |
| 409 | 状態が合わない | 満員・すでに別のグループ・動画が2本目・記録の種類に合わないスタンプ |
| 410 | 期限切れ | 招待リンク |
| 413 | 大きすぎる | 使わない。GPX・動画の上限超えは、署名付き POST の条件で **S3 がブラウザに直接エラーを返す**（API を通らない）。画面は送る前にサイズを検査し、S3 のエラーも「大きすぎます」と表示する |
| 500 | サーバーの不具合 | 想定外。詳細は返さず、ログにだけ残す |

---

## 6. セキュリティ設計

| 脅威 | 対策 | 確かめ方（テスト） |
|------|------|--------------------|
| 他グループのデータが見える | **記録を取るクエリは1か所の共通関数を通す**。その関数が、グループのメンバーかの条件（`group_members` との結合）を必ず付ける。個別の API に条件を散らさない。他グループのものは 404 | 結合テスト: 別グループの人が `/records/{id}`・`/feed`・`/videos/{id}/url` を呼ぶと 404 |
| 招待リンクの推測・使い回し | 128 ビット以上の乱数・DB にはハッシュだけ・7日の期限・取り消せる | 期限切れが 410・満員が 409 |
| 動画の URL が漏れる | 署名付き URL は短い有効期限（5分。既定）で、発行のたびに権限を確かめる。仲間は `visible_until` の前だけ | 期限後に仲間が呼ぶと 403 |
| 大きなファイル・形式違い | 動画は署名の条件にサイズの上限（10MB）と形式を入れる。GPX は画面で5MB の上限と XML の検査をし、API は座標の範囲（緯度 ±90・経度 ±180）と点の数（3,000）を再確認する | 範囲外の座標が 400 |
| SQL インジェクション | Drizzle のパラメータ渡しだけを使う。SQL 文字列を手で組み立てない | — |
| XSS | React の自動エスケープ。`dangerouslySetInnerHTML` を使わない。コメント・名前はそのまま保存し、表示のときにエスケープされる | コメントに `<script>` を入れても文字として出る |
| ログイン情報の漏れ | パスワードは better-auth のハッシュ化に任せる。ログにパスワード・Cookie・招待リンクの値・署名付き URL を出さない | ログの出力をテストで検査する |
| 二重送信 | 作成系は端末で作った ID で冪等にする | 同じ ID を2回送って1件 |

### ログ

NestJS が構造化ログ（JSON）を出す。レベルは ERROR（即対応）・WARN（潜在的な問題）・INFO（業務上の重要イベント。グループの作成・参加、動画の発行など）・DEBUG（開発調査用）。本番は INFO。1行に、リクエスト ID・ユーザー ID（本人を特定できる値だけ。メールアドレスは出さない）・パス・ステータス・処理時間を持つ。詳しくは [operations.md](./operations.md)。

---

## 7. 細かい取り決め（テスト設計の洗い出しで決めたもの）

testing-design.md が「書かれていない」と洗い出した振る舞いを、ここで決める。本人に確認していない既定（判断ログ 01-5 の決定19と同じ扱い）。

| 場面 | 決め方 | コード |
|------|--------|--------|
| 同じセット番号を、別の ID で2回送る | 2回目は作らない | 409 `SET_NUMBER_TAKEN` |
| 休み・ランの記録に、筋トレのセットを足す | 作らない | 409 `RECORD_KIND_MISMATCH` |
| セット番号（`setNo`）の範囲 | 1〜99 の整数（設計書に上限が無かったので、1つの種目で足りる数として置いた既定。DB は CHECK 制約でも守る） | 範囲の外は 400 |
| セットの種目が、存在しない・他の人が追加した種目 | 作らない（存在を教えない） | 404 `EXERCISE_NOT_FOUND` |
| 他の人のセットと同じ `id` を送った | 作らず、中身も返さない | 404 `SET_NOT_FOUND` |
| 休みを、別の ID で同じ日に2回送る | 新しく作らず、すでにある休みを返す（休みは1日1件） | 200 |
| 記録・セットを消した後の、もう一度の削除（再送・二重タップ） | **2回目は 404**（記録は `RECORD_NOT_FOUND`、セットは `SET_NOT_FOUND`）。招待の取り消し（204 の冪等）と違い、消えた行の持ち主はもう分からない。「無い id は 204、他人の id は 404」にすると、204 か 404 かで他人の記録の有無が分かってしまうので、**無い・他人の・もう消した、をすべて同じ 404 にそろえた**。画面は 404 を「もう消えている」と受け取ればよい | 404 |
| 記録を消したときの、ゴースト（前回）・自己ベスト | 消した記録は「前回」の元から外れる（前回は消えていない記録だけを見る）。すでに表示した結果は出し直さない | — |
| 一覧の `limit`・`cursor`・`kind` | `limit` は 1〜100 の整数（既定 20。設計書は 20 だけで上限が無かったので、1回で全件を取れないよう 100 を置いた既定）。`kind` は workout / run / rest。`cursor` は前の応答の `nextCursor` だけ（壊れていれば 400） | 範囲の外は 400 `VALIDATION_ERROR` |
| 記録の詳細を見られる人 | 持ち主と、**同じグループ**の人。グループを出た人の記録は、出たあとは仲間から見えない（T-GRP-07）。判定は `group_members` の同じ `group_id` を1か所の関数（`backend/src/records/record-access.ts` の `ownerInMyGroup`・`visibleToMe`）で引く。足跡・スタンプ・コメントも同じ関数を通す | 見えない相手には 404 |
| 招待リンクの判定の順番 | 取り消し済み（404）→ 期限切れ（410）→ すでに別のグループ（409 `ALREADY_IN_GROUP`）→ 満員（409 `GROUP_FULL`） | 左の順に最初に当たったもの |
| 招待の期限ちょうど | `expires_at` 以後は期限切れ（ちょうどの瞬間は無効） | 410 |
| 動画の見られる期限ちょうど | `visible_until` 以後は、仲間には見せない（本人は見られる） | 403 |
| コメントの「50字」 | Unicode の**コードポイント数**で数える（画面は `Array.from(text).length`、API も同じ、DB の `char_length` と一致）。絵文字1つも1字 | 51字目は 400 |
| GPX の点の数が 3,000 を超える | 画面が間引いてから送る。API に 3,000 超が届いたら受けない | 400 |
| 1回の運動の区切り（3時間） | **画面が新しい記録を作る判定**は変えない（最後のセットから3時間以上で別の記録）。加えて、**「いま記録中か」はサーバーが読み出すときに判定する**（N1・N2）: 終了（`ended_at`）を押しておらず、最後のセット（`workout_sets.created_at` の最大。無ければ記録の時刻）から3時間たっていなければ `active: true`（`backend/src/common/workout-session.ts`）。**定期実行は置かない**（読み出すときに計算するだけ）。詳細 `GET /records/{id}` と一覧 `GET /records` の筋トレに `active` が付く（ランと休みには付かない）。セットには `createdAt` が付く。画面は、メモリの続きの記録が無いとき、一覧の `active` な今日の記録を続きにする | — |
| 日付をまたぐ運動 | 記録の `local_date` は、**記録を作った時点**（最初のセット）の日付 | — |
| 重量を軽くして回数を稼いだとき | 決定14のとおり「重量×回数」が大きければ「上回った」（例: 40kg×10 → 30kg×14 は 420 対 400 で上回る）。変えない | — |
| 送れなかったときの送信待ちの扱い（F-30） | 5xx・408・429・ネットワーク断は**送信待ちに残して**、間隔を空けて再送する（件数の上限なし。帯に「送信待ち N件」）。作成系は冪等なので再送は安全。400・403・409 は再送しても直らないので送信待ちから外し、「送れなかった記録」として1回だけ知らせる。401 は捨てない（再ログイン後に送る）。404 は親（記録の作成）の順番待ちの可能性があるので、同じ `scope` の中で親が成功するまで待つ（判断ログ 01-7） | — |
| 冪等な作成で、**他人の** ID とぶつかったとき | 衝突したら既存の行を読み、`user_id` が自分でなければ **404**（存在を教えない。4章の 404 と同じ方針）、自分なら 200 で同じ内容。セットは、親の `records.user_id` が自分かを必ず確かめる | 404 |
| 電波がないときの結果・自己ベスト・日付 | 比べ方（決定14）と日本時間の `local_date` の計算を**共通の関数**にし、画面と API の両方で使う。画面はその場で仮に表示し、**API の応答が正**。違えば画面を直す（祝福は出し直さない）。前回は「`recorded_at` が自分より前の記録」だけを見る（再送で前回が入れ替わらないように） | — |
| スタンプ・コメントの二重削除 | 2回目は 404（`REACTION_NOT_FOUND`・`COMMENT_NOT_FOUND`）。他の人のものは 403。ただし**別のグループの記録**は、スタンプ・コメントがあっても 404 `RECORD_NOT_FOUND`／`COMMENT_NOT_FOUND`（403 にすると存在が分かるため） | 404・403 |
| スタンプと記録の種類（T-STP-06） | 休みの記録には休み用（`rest_slow`・`rest_again`・`rest_night`・`rest_tea`）だけ、筋トレ・ラン・投稿には通常（`nice`・`fire`・`clap`・`smile`・`strong`・`congrats`・`respect`・`together`）だけ。合わない組み合わせは 409 `RECORD_KIND_MISMATCH`。一覧は `backend/src/feed/stamps.ts` の定数が正で、画面設計書の表と同じ | 409 |
| 空白だけのコメント（T-CMT-07） | 受け付けない（`trim()` して空なら 400）。それ以外は前後の空白も含めてそのまま保存する | 400 |
| 週の合計の「記録した人数」 | 筋トレかランを記録した人だけ数える（休みは数えない）。自分が休んでも仲間の数字は減らず、増えもしない | — |

### 共通の部品とトークン（束 B00・画面の置き換えは B13）

| 項目 | 決めたこと |
|---|---|
| ボタンの型（A13-3） | `ThickButton` の `variant` で3つ: `primary`（濃ティールの厚みボタン・その画面で大事な1つ）／`secondary`（白地に枠・ほかの選択肢）／`link`（文字リンク・戻る・やめる。下線つき・高さ 44px 以上）。`variant` を渡さなければ従来どおり `tone` で決まる |
| タブの印（A04-9） | 仲間タブの赤い点をやめ、バッジにする。API が `newCount` を返せばその数字（10件以上は `9+`）、返さない間は「新」の字。読み上げは「新着N件」。**件数を返すには `GET /feed/unread` に `newCount` を足す API 側の変更が要る（別の束）** |
| キャラの位置（A13-4） | `Sprite` の `placement="corner"` で右上の角（72px・`pointer-events-none`）に固定。見出し側は `PageTitle` の `reserveCorner` で右を空ける |
| 文字のトークン（A13-5・V-08） | `globals.css` に `--text-page-title: 28px`（h1）・`--text-section-title: 18px`・`--text-note: 13px`（色は付けない。面に合わせて `text-fg-muted` などを添える。同じ名前の色を持たせると `text-note` が色まで上書きするため、`--color-note` は Issue #427 で削除）。使うときは `text-page-title` などのクラス。16・18・32px の h1 と 11・12px の注記は B13 でトークンへ置き換える |

**ボタンと部品の役割（束 D0・02-9）**。色を直書きした独自ボタンはやめ、画面は `components/fitlog/thick-button.tsx`（`ThickButton`）に任せる。

| 役割 | `variant` | 見た目（色） | 使いどころ |
|---|---|---|---|
| 主 | `primary` | 濃ティール（`teal-dark`）の面・白い字・厚みあり | その画面でいちばん大事な1つ（できた・保存） |
| 副 | `secondary` | 薄ティール（`teal-light`）の面・濃いティールの字（`brand`）・厚みなし | ほかの選択肢（やめる・あとで・短くする） |
| 文字・リンク | `link` | 面なし・`brand` の字に下線 | 戻る・休む・取り込みなど軽い操作 |
| アイコン | `icon` | 面なしの丸（44px）・`fg-muted` の字。`aria-label` 必須 | とじる（×）・メニュー（…）・前へ/次へ |
| 主（色の面の上） | `accent` | 黄（`gold`）の面・濃い字・厚みあり | ティールのカードの中の主ボタン（続ける・はじめる） |
| 危険 | `danger` | 濃いコーラル（`coral-strong`）の面・白い字・厚みあり | 取り消せない操作（削除・アカウント削除） |

- 押せる大きさは 44px 以上。副・アイコンは押すと少しへこむ（`fl-tap`）。
- 移動するもの（`Link`・`a`）は、同じ見た目を `buttonClass({ variant })` から受け取る（手書きしない。D0-1・Issue #425）。
- 生の `<button>` は、切り替え・タイル・開閉・数字の操作（＋/−）・メニュー・開始・部品の役割だけ。ファイルと数を `app/button-roles.test.ts` に持ち、表に無い形が増えたら落ちる。
- 例外（部品にしない）: 選ぶと色が変わる**切り替え**（`aria-pressed` のチップ・タブ・日付マス）、動画やカード全体を押せるタイル、数字を直接入れる大きな数字欄。これらは「選択状態」が主役で、ボタンの型ではない。
- 選択は `Segmented`（1つ選ぶ）・`Switch`（オン/オフ）・`Checkbox`（同意など）を使い、ブラウザ標準の部品（青いラジオ・四角・select）は出さない。入力欄は `Input`・`Textarea`（`fieldClass` 共通）。
- 2行以上の説明は `InfoTip`（「?」を押すと開く）に入れる。最初の1回だけ見せる案内はそのまま出す。
- ロゴは `Logo`（`public/logo.svg` と同じ絵）。空の画面は `EmptyState`（キャラ＋一文＋次の一手）。小さな動き（`fl-pop-in`・`fl-done-pop`・`fl-tap`）は「動きを減らす」設定で止まる。

### 表記ルールと言い換え表（束 B13・A13-2・N-05・V-08）

| 項目 | 決めたこと |
|---|---|
| 英字ラベル（A13-2） | 画面に出る札（`fl-tag`）・見出し・ボタンに英字だけの言葉（TEAM・NEXT・NOW など）を使わない。日本語にする。BMI・kg・GPS など、そのまま通じる単位・略語だけは残す |
| 漢字とひらがな（A13-2。2026-11-26 改訂） | 分かりやすさを中心にする。画面の名前・見出しは漢字の言葉でよい（今日・仲間・自分）。英語も、そのまま通じるものは可（ホーム・レポート）。1つの言葉は全画面で同じ書き方にする。旧ルール「ひらがな中心（きょう・なかま）」は、読みにくいので改めた |
| 見出し h1（V-08） | 全画面 `text-page-title`（28px）の1種類。16・18・26・32px などの個別の大きさは使わない。画面の中の節は `text-section-title`（18px） |
| 注記・補足（A13-5） | `text-note`（13px）以上。`text-xs`・`text-[9〜12px]` は使わない（`app/type-and-words.test.ts` が機械で見張る） |

言い換え表（画面・テスト・e2e はすべて右の言葉）。

| 前 | 後 | 理由 |
|---|---|---|
| TEAM | なかま | 画面名「なかま」と同じ言葉にそろえる |
| INVITE | 招待 | 設定の「招待」と同じ |
| RUN | ラン | タブ名と同じ |
| FITLOG（ログイン画面の札）・ロゴの字 | FitLog | ロゴの字はカタカナ（フィットログ）にしていたが、本人の指示（実機チェック⑰・11/27）で **FitLog（英字）に戻した**。分かりやすさ中心でも、アプリ名は固有名詞として英字にする |
| NEXT / DONE / REST（今日の札） | つぎ / おわり / おやすみ | 今日の画面の言葉と同じ |
| NOW（記録中の札） | いま | 同上 |
| ルーティン | いつものメニュー | カタカナ語は初見で通じにくい。保存して繰り返すもの、が分かる言葉にした |
| 次の1枚（今日のカード） | つぎにやること | 「1枚」が何か分からなかった |
| 記録をくわしく（自分タブの入口） | 記録のまとめ | 動詞の途中で切れた言い方をやめ、名前にした |
| ヒートマップ | からだの図 | 体の図で、どこをきたえたかを見るものだと分かる言葉にした |

ラストレップ（A06-2）・GPX（A07-7）は各束で対応済みのため、この束の対象外。バックエンドが返すエラー文（例: 「ルーティンは5つまでです」）は API 側の変更になるので、この束では触っていない。→ 束 B17（#325）で「いつものメニューは5つまでです」などにそろえた。
