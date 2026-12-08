import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RecordStage, coinCounts } from './record-stage';

// キャラの中身（アバターの取得）はここでは見ない。ポーズだけ分かる印にする
vi.mock('@/components/fitlog/my-chara', () => ({
  MyChara: ({ pose }: { pose: string }) => <div data-testid="chara" data-pose={pose} />,
}));

const base = { closer: <button>×</button>, title: 'ベンチプレス', done: 2, total: 5, pct: 40, progressText: '2セット できた（前回は5セット）', cheering: false, cheerCount: 0 };

describe('coinCounts（金のコインの数）', () => {
  it('前回のセット数ぶんのコインのうち、できた数が金', () => {
    expect(coinCounts(2, 5)).toEqual({ coins: 5, gold: 2 });
  });
  it('前回より多くできたら、コインも増えて全部金', () => {
    expect(coinCounts(7, 7)).toEqual({ coins: 7, gold: 7 });
  });
  it('0セットでも、コインは1つ（空）出る', () => {
    expect(coinCounts(0, 0)).toEqual({ coins: 1, gold: 0 });
  });
  it('12 個までにして、超えたら割合で金にする', () => {
    expect(coinCounts(10, 20)).toEqual({ coins: 12, gold: 6 });
    expect(coinCounts(20, 20)).toEqual({ coins: 12, gold: 12 });
  });
});

describe('RecordStage（記録中の運動場）', () => {
  it('進み具合は読み上げ用の progressbar に載せ、コインは金と空で並ぶ', () => {
    render(<RecordStage {...base} />);
    const bar = screen.getByRole('progressbar', { name: 'できたセット' });
    expect(bar).toHaveAttribute('aria-valuenow', '40');
    expect(bar).toHaveAttribute('aria-valuetext', '2セット できた（前回は5セット）');
    const coins = bar.querySelectorAll('[data-coin]');
    expect([...coins].map((c) => c.getAttribute('data-coin'))).toEqual(['gold', 'gold', 'empty', 'empty', 'empty']);
  });

  it('ふだんはトレーニング中のポーズで、+1 は出ない', () => {
    render(<RecordStage {...base} />);
    expect(screen.getByTestId('chara')).toHaveAttribute('data-pose', 'train');
    expect(screen.queryByTestId('record-plus1')).not.toBeInTheDocument();
  });

  it('「できた」の直後はガッツポーズになり、+1 が出て、最新のコインが弾む', () => {
    render(<RecordStage {...base} done={3} cheering cheerCount={1} />);
    expect(screen.getByTestId('chara')).toHaveAttribute('data-pose', 'cheer');
    expect(screen.getByTestId('record-plus1')).toHaveTextContent('+1');
    const gold = screen.getByRole('progressbar').querySelectorAll('[data-coin="gold"]');
    expect(gold).toHaveLength(3);
    expect(gold[2].className).toContain('fl-coin-pop');
    expect(gold[1].className).not.toContain('fl-coin-pop');
  });

  it('×（とじる）と種目名（h1）とキャラが同じ見出しに並び、ジムの帯は無い（M4）', () => {
    render(<RecordStage {...base} />);
    const header = screen.getByTestId('screen-header');
    expect(header).toContainElement(screen.getByRole('button', { name: '×' }));
    expect(header).toContainElement(screen.getByRole('heading', { level: 1, name: 'ベンチプレス' }));
    expect(header).toContainElement(screen.getByTestId('chara'));
    expect(screen.getByTestId('record-stage').outerHTML).not.toContain('gym.png');
  });
});
