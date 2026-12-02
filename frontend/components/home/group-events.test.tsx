import { render, screen } from '@testing-library/react';
import type { GroupEventResponse } from '@/lib/api/generated';
import { GroupEvents, groupEventText } from './group-events';

const ev = (over: Partial<GroupEventResponse>): GroupEventResponse => ({ kind: 'joined', at: '2026-11-26T03:00:00.000Z', actorId: 'u2', actorName: 'はなこ', ...over });

describe('GroupEvents（出来事の1行。02-9 PR 7b）', () => {
  it('文言: 加わった・ミッションを変えた。自分は「あなた」・退会した人は「だれか」', () => {
    expect(groupEventText(ev({}), 'u1')).toBe('はなこさんが仲間に加わりました');
    expect(groupEventText(ev({ actorId: 'u1', actorName: 'たろう' }), 'u1')).toBe('あなたが仲間に加わりました');
    expect(groupEventText(ev({ kind: 'mission' }), 'u1')).toBe('はなこさんがミッションを変えました');
    expect(groupEventText(ev({ kind: 'mission', actorId: null, actorName: null }), 'u1')).toBe('だれかがミッションを変えました');
  });

  it('出来事を1行ずつ出す。無いとき・古い応答（events なし）は何も出さない', () => {
    const { rerender, container } = render(<GroupEvents events={[ev({}), ev({ kind: 'mission', at: '2026-11-27T01:00:00.000Z' })]} meId="u1" />);
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    rerender(<GroupEvents events={[]} meId="u1" />);
    expect(container).toBeEmptyDOMElement();
    rerender(<GroupEvents events={undefined} meId="u1" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('続けて加わった人は1行にまとめ、新しい順に並べる（02-10 監査 #9）', () => {
    const events = [
      ev({ actorId: 'u2', actorName: 'はなこ', at: '2026-12-02T01:00:00.000Z' }),
      ev({ actorId: 'u3', actorName: 'じろう', at: '2026-12-02T02:00:00.000Z' }),
      ev({ actorId: 'u4', actorName: 'さぶろう', at: '2026-12-02T03:00:00.000Z' }),
      ev({ kind: 'mission', at: '2026-11-20T01:00:00.000Z' }),
    ];
    render(<GroupEvents events={events} meId="u1" />);
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('さぶろうさん・じろうさん・はなこさんが仲間に加わりました');
    expect(items[1]).toHaveTextContent('ミッションを変えました');
  });
});
