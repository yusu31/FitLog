import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { installFakeApi, renderWithQuery } from '@/lib/test/fake-api';
import { MyChara, TAP_REACTION_MS } from './my-chara';

describe('MyChara（自分のキャラ・F-32）', () => {
  it('保存した見た目が読めたら、その見た目で組み立てる（髪 3・青いバンダナ）', async () => {
    installFakeApi({ '/api/avatar': { status: 200, body: { body: 'B', hair: 3, hairColor: 'red', shirtColor: 'navy', pantsColor: 'black', accessory: 'bandana' } } });
    renderWithQuery(<MyChara pose="idle" size={64} />);
    const chara = await screen.findByTestId('chara');
    expect(chara.innerHTML).toContain('bandana');
    expect(screen.queryByTestId('sprite')).toBeNull();
  });

  it('読めなかった（失敗した）ときは、既定と同じ1枚絵の Sprite を出す', async () => {
    installFakeApi({ '/api/avatar': { status: 500 } });
    renderWithQuery(<MyChara pose="idle" size={64} />);
    await waitFor(() => expect(screen.getByTestId('sprite')).toBeInTheDocument());
    expect(screen.queryByTestId('chara')).toBeNull();
  });

  it('tappable のときタップすると、ポーズが cheer に変わり、はねる。しばらくすると元に戻る', async () => {
    installFakeApi({ '/api/avatar': { status: 500 } });
    renderWithQuery(<MyChara pose="idle" size={64} tappable />);
    await waitFor(() => expect(screen.getByTestId('sprite')).toBeInTheDocument());
    const wrap = screen.getByTestId('tappable-chara');
    expect(wrap.className).not.toContain('fl-hop');
    fireEvent.click(wrap);
    expect(screen.getByTestId('sprite').dataset.pose).toBe('cheer');
    expect(screen.getByTestId('tappable-chara').className).toContain('fl-hop');
    await waitFor(() => expect(screen.getByTestId('sprite').dataset.pose).toBe('idle'), { timeout: TAP_REACTION_MS + 500 });
  });

  it('tappable でなければ、タップの入れ物を作らない（既存の画面は変わらない）', async () => {
    installFakeApi({ '/api/avatar': { status: 500 } });
    renderWithQuery(<MyChara pose="idle" size={64} />);
    await waitFor(() => expect(screen.getByTestId('sprite')).toBeInTheDocument());
    expect(screen.queryByTestId('tappable-chara')).toBeNull();
  });
});
