import { SETTINGS_ENTRIES, normalizeQuery, searchSettings } from './settings-search';

const labels = (q: string) => searchSettings(q).map((e) => e.label);

describe('searchSettings（設定の検索・02-10 C-09）', () => {
  it('呼び名が変わっても別名で見つかる（通知でも おしらせ が出る）', () => {
    expect(labels('通知')).toContain('おしらせ');
    expect(labels('お知らせ')).toContain('おしらせ');
  });
  it('項目名・補足・別名のどれでも見つかる（ダークモード→画面の色／パスワード・退会→アカウントの設定）', () => {
    expect(labels('ダークモード')).toEqual(['画面の色']);
    expect(labels('パスワード')).toEqual(['アカウントの設定']);
    expect(labels('退会')).toEqual(['アカウントの設定']);
    expect(labels('招待')).toContain('グループ');
  });
  it('全角・半角・大文字小文字・カタカナとひらがなの違いを無視する', () => {
    expect(labels('ＣＳＶ')).toEqual(['記録の書き出し']);
    expect(labels('csv')).toEqual(['記録の書き出し']);
    expect(labels('ろぐあうと')).toEqual(['ログアウト']);
    expect(normalizeQuery('  ＫＧ　 ポンド ')).toBe('kg ぽんど');
  });
  it('空白で区切った語は、すべて含む項目だけ（AND）。空・空白だけは何も返さない', () => {
    expect(labels('通知 時刻')).toEqual(['記録していない日に誘う']);
    expect(searchSettings('')).toEqual([]);
    expect(searchSettings('   ')).toEqual([]);
    expect(labels('ぜったいにない言葉')).toEqual([]);
  });
  it('どの項目にも行き先がある（別の画面か、この画面の見出し）。同じ名前の項目は無い', () => {
    for (const e of SETTINGS_ENTRIES) expect(Boolean(e.href) !== Boolean(e.anchor)).toBe(true);
    expect(new Set(SETTINGS_ENTRIES.map((e) => e.label)).size).toBe(SETTINGS_ENTRIES.length);
  });
});
