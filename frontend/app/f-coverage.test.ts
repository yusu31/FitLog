import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// 02-10 H-01: 機能（F 番号）ごとに、それを守るテストのファイルを1つ以上持つ。
// docs/testing-design.md の表は ID（T-VID など）で書いてあるが、コード側にその ID は無く、表とテストが結びついていなかった。
// ここでは実在するファイルで結ぶ。要件に F 番号を足したのにここに無い／ファイルが消えた／テストが空、を落とす。
// F-18 のように「作らない」と決めた物は NOT_BUILT に理由つきで置く（空にしない）。
const repo = join(__dirname, '..', '..');

const COVERAGE: Record<string, string[]> = {
  'F-01': ['backend/test/auth.e2e-spec.ts', 'frontend/components/auth/auth-forms.test.tsx', 'frontend/e2e/smoke.spec.ts'],
  'F-02': ['backend/test/groups.e2e-spec.ts', 'backend/test/invitations.e2e-spec.ts', 'frontend/e2e/invite.spec.ts'],
  'F-03': ['backend/test/sets.e2e-spec.ts', 'backend/src/records/set-input.spec.ts', 'frontend/components/record/record-view.test.tsx'],
  'F-04': ['backend/test/run.e2e-spec.ts', 'frontend/components/run/run-view.test.tsx'],
  'F-05': ['backend/src/common/ghost.spec.ts', 'backend/test/ghost.e2e-spec.ts', 'frontend/components/record/ghost-bar.test.tsx'],
  'F-06': ['backend/src/common/achievements.spec.ts', 'frontend/components/record/result-sheet.test.tsx'],
  'F-07': ['backend/src/common/week.spec.ts', 'backend/src/common/local-date.spec.ts', 'backend/test/week.e2e-spec.ts', 'frontend/components/log/log-view.test.tsx'],
  'F-08': ['frontend/components/rest/rest-view.test.tsx', 'backend/test/records.e2e-spec.ts'],
  'F-09': ['backend/test/feed-social.e2e-spec.ts', 'frontend/components/friends/feed-section.test.tsx'],
  'F-10': ['backend/src/feed/stamps.spec.ts', 'backend/test/feed-social.e2e-spec.ts', 'frontend/components/friends/stamp-button.test.tsx'],
  'F-11': ['frontend/components/home/home-view.test.tsx', 'frontend/e2e/smoke.spec.ts'],
  'F-12': ['backend/test/heatmap.e2e-spec.ts', 'frontend/lib/heatmap.test.ts', 'frontend/components/me/heatmap-section.test.tsx'],
  'F-13': ['backend/src/videos/video-expiry.spec.ts', 'backend/src/videos/video-gate.spec.ts', 'backend/test/videos.e2e-spec.ts', 'frontend/components/record-detail/video-player.test.tsx'],
  'F-14': ['frontend/lib/gpx/parse-gpx.test.ts'],
  'F-15': ['frontend/components/record-detail/route-map.test.tsx', 'frontend/lib/map/route-geo.test.ts'],
  'F-16': ['backend/test/friend-ghost-copy.e2e-spec.ts', 'frontend/lib/home-ghost.test.ts'],
  'F-17': ['backend/test/map-ghost.e2e-spec.ts', 'frontend/lib/map/ghost-legend.test.ts'],
  'F-19': ['frontend/components/record/result-sheet.test.tsx'],
  'F-20': ['backend/src/common/stats.spec.ts', 'frontend/components/me/stats-view.test.tsx'],
  'F-21': ['backend/test/records.e2e-spec.ts', 'frontend/components/record/record-view.test.tsx'],
  'F-22': ['backend/test/stats.e2e-spec.ts', 'frontend/components/me/stats-view.test.tsx'],
  'F-23': ['frontend/lib/menu-suggestion.test.ts'],
  'F-24': ['backend/test/friend-ghost-copy.e2e-spec.ts'],
  'F-25': ['frontend/lib/pwa/manifest.test.ts', 'frontend/lib/pwa/use-install-prompt.test.tsx', 'frontend/components/settings/preferences-section.test.tsx'],
  'F-26': ['frontend/components/me/stats-view.test.tsx'],
  'F-27': ['frontend/components/me/report-charts.test.tsx', 'frontend/lib/charts.test.ts'],
  'F-28': ['frontend/lib/japan-route.test.ts', 'frontend/components/me/japan-map.test.tsx'],
  'F-29': ['backend/src/common/achievements.spec.ts', 'frontend/components/me/stats-view.test.tsx'],
  'F-30': ['frontend/lib/offline/offline-flow.test.tsx', 'backend/test/records.e2e-spec.ts'],
  'F-31': ['frontend/components/fitlog/sprite.test.tsx', 'frontend/lib/today-pose.test.ts'],
  'F-32': ['frontend/components/chara/chara-editor.test.tsx', 'backend/test/avatar.e2e-spec.ts'],
  'F-33': ['frontend/components/settings/credits-view.test.tsx'],
  'F-34': ['frontend/lib/rest-timer.test.ts', 'frontend/components/record/rest-timer-bar.test.tsx'],
};
const NOT_BUILT: Record<string, string> = {
  'F-18': '要件 4.2「できれば」の枠。FIT の取り込みはまだ作っていない（features.md は「着手するときに受け入れ条件を足す」）',
};

const requirementIds = [...readFileSync(join(repo, 'docs', 'requirements.md'), 'utf8').matchAll(/^\| (F-\d+) \|/gm)].map((m) => m[1]);

describe('機能（F 番号）ごとの守るテスト（H-01）', () => {
  it('要件の F 番号がすべて、守るテストか「作らない」の理由を持つ', () => {
    const missing = requirementIds.filter((id) => !(id in COVERAGE) && !(id in NOT_BUILT));
    expect(missing).toEqual([]);
    expect(requirementIds.length).toBeGreaterThanOrEqual(34);
  });

  it('対応表にあるのに要件に無い F 番号（消えた・書き間違い）が無い', () => {
    const extra = [...Object.keys(COVERAGE), ...Object.keys(NOT_BUILT)].filter((id) => !requirementIds.includes(id));
    expect(extra).toEqual([]);
  });

  it('守るテストのファイルが実在し、テストが1つ以上ある', () => {
    const bad: string[] = [];
    for (const [id, files] of Object.entries(COVERAGE)) {
      if (files.length === 0) bad.push(`${id}: ファイルが空`);
      for (const f of files) {
        const p = join(repo, f);
        if (!existsSync(p)) bad.push(`${id}: ${f} が無い`);
        else if (!/\b(it|test)(\.each)?\s*[(\`]/.test(readFileSync(p, 'utf8'))) bad.push(`${id}: ${f} にテストが無い`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('「作らない」の理由が空でない', () => {
    for (const reason of Object.values(NOT_BUILT)) expect(reason.length).toBeGreaterThan(10);
  });
});
