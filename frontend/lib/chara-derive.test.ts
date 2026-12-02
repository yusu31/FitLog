import { deriveChara, DEFAULT_CHARA } from './chara';

describe('deriveChara（保存したキャラが無い仲間の見た目。02-10 監査 #7）', () => {
  it('同じ id ならいつも同じ見た目', () => {
    expect(deriveChara('demo-1')).toEqual(deriveChara('demo-1'));
  });

  it('id が違えば見た目が変わる（デモの4人は全員ちがう）', () => {
    const looks = ['demo-1', 'demo-2', 'demo-3', 'demo-4'].map((id) => JSON.stringify(deriveChara(id)));
    expect(new Set(looks).size).toBe(4);
  });

  it('体型と小物は既定のまま、既存の選択肢だけを使う', () => {
    const c = deriveChara('someone');
    expect(c.body).toBe(DEFAULT_CHARA.body);
    expect(c.accessory).toBe(DEFAULT_CHARA.accessory);
  });
});
