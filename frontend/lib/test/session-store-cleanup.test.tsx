import { render } from '@testing-library/react';
import { authClient } from '@/lib/auth-client';
import { useAppSession } from '@/lib/use-app-session';

// CI が時々赤くなる原因（Issue #745）の再発防止。
// 画面が session を読むと、better-auth は窓（window）に耳をつける。画面を外すと、nanostores は約1秒後に
// その耳を外すタイマーを仕掛ける。テストファイルが先に終わって jsdom が片づくと、タイマーが
// 無くなった window を触って TypeError になり、全件合格でも Vitest が終了コード1にする。
// そこで、1件ごとの後片づけ（vitest.setup.ts）で session の store をすぐ止める。
// 2件は順番に動く：1件目が session を使い、2件目が「前の後片づけで止まっているか」を見る。
const sessionStore = () => authClient.$store.atoms.session as unknown as { active?: boolean };

function Probe() {
  useAppSession();
  return null;
}

describe('session の store の後片づけ', () => {
  it('1件目: 画面が session を読むと、store が動き出す', () => {
    render(<Probe />);
    expect(sessionStore().active).toBe(true);
  });

  it('2件目: 前のテストが終わったら、store は止まっていて、1秒後のタイマーを待たない', () => {
    expect(sessionStore().active).toBeFalsy();
  });
});
