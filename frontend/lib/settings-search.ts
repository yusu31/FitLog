// 設定の検索（02-10 C-09・Issue #573）。範囲は設定画面の中だけ（アプリ全体の検索は作らない）。
// 項目名のほかに別名を持つ（「通知」でも「おしらせ」が出る・「ダークモード」で画面の色が出る）。
// 行き先は、別の画面（href）か、この画面の中の見出し（anchor＝見出しの id）のどちらか。
export type SettingsEntry = {
  label: string;
  hint: string;
  keywords: string[];
  href?: string;
  anchor?: string;
};

export const SETTINGS_ENTRIES: readonly SettingsEntry[] = [
  { label: 'おしらせ', hint: 'スタンプ・コメント・仲間の動き', keywords: ['通知', 'お知らせ', '未読', 'スタンプ', 'コメント'], href: '/notifications' },
  { label: '名前', hint: '表示名を変える', keywords: ['ユーザー名', 'ニックネーム', '表示名', 'メールアドレス'], anchor: 'inline-name' },
  { label: 'アカウントの設定', hint: 'パスワード・からだ・退会', keywords: ['パスワード', '身長', '体重', 'からだ', '退会', '削除', 'アカウント'], href: '/settings/account' },
  { label: 'ログアウト', hint: 'アカウント', keywords: ['サインアウト', 'ろぐあうと'], anchor: 'account-heading' },
  { label: 'グループ', hint: '仲間・招待・抜ける', keywords: ['仲間', '招待', 'QR', 'リンク', '抜ける', '脱退', 'ミッション', 'メンバー'], href: '/settings/group' },
  { label: '画面の色', hint: '明るい・暗い・端末に合わせる', keywords: ['ダークモード', 'テーマ', '暗い', '夜', '見た目', 'ライト'], anchor: 'appearance-heading' },
  { label: '最初に開くタブ', hint: '表示', keywords: ['起動', 'ホーム', '開く'], anchor: 'prefs-display' },
  { label: '重さの単位', hint: 'kg・lb', keywords: ['キロ', 'ポンド', 'kg', 'lb', '単位'], anchor: 'prefs-display' },
  { label: '通知の種類', hint: '届けるおしらせを選ぶ', keywords: ['おしらせ', 'スタンプ', 'コメント', 'オフ'], anchor: 'prefs-notify' },
  { label: '記録していない日に誘う', hint: '誘う時刻', keywords: ['リマインド', 'お誘い', '時刻', '時間', '通知', 'おしらせ'], anchor: 'prefs-notify' },
  { label: '動画を自動で再生する', hint: '動画', keywords: ['自動再生', 'オートプレイ', '2秒動画', 'ビデオ'], anchor: 'prefs-video' },
  { label: '利用規約', hint: 'このアプリについて', keywords: ['規約', '同意'], anchor: 'prefs-about' },
  { label: 'プライバシー', hint: 'このアプリについて', keywords: ['個人情報', 'データの扱い'], anchor: 'prefs-about' },
  { label: '版', hint: 'このアプリについて', keywords: ['バージョン', 'リビジョン'], anchor: 'prefs-about' },
  { label: 'ヘルプ・使い方', hint: '困ったときに', keywords: ['困った', '忘れた', '使い方', 'FAQ', '質問'], href: '/settings/help' },
  { label: 'クレジット', hint: '素材の作者とライセンス', keywords: ['ライセンス', '素材', '作者', 'キャラ'], href: '/settings/credits' },
  { label: '記録の書き出し', hint: 'データ', keywords: ['エクスポート', 'CSV', 'バックアップ', 'ダウンロード', 'データ'], anchor: 'help-heading' },
  { label: 'ホーム画面に追加', hint: 'アプリのように使う', keywords: ['インストール', 'PWA', 'アイコン', 'ショートカット'], anchor: 'help-heading' },
];

// 照合のための正規化。大文字小文字・全角半角（NFKC）・カタカナ→ひらがな・空白を同じ形にそろえる
export const normalizeQuery = (s: string): string =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/\s+/g, ' ')
    .trim();

// 空白で区切った語を、すべて含む項目だけ返す（項目名・補足・別名のどれかに入っていればよい）。語が空なら空配列
export function searchSettings(query: string, entries: readonly SettingsEntry[] = SETTINGS_ENTRIES): SettingsEntry[] {
  const words = normalizeQuery(query).split(' ').filter(Boolean);
  if (words.length === 0) return [];
  return entries.filter((e) => {
    const haystack = normalizeQuery([e.label, e.hint, ...e.keywords].join(' '));
    return words.every((w) => haystack.includes(w));
  });
}
