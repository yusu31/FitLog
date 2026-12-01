import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

// 02-10 G-40: README と docs の相対リンク・画像が、実在するファイルを指す（提出物のリンク切れを落とす）。
// http(s)・mailto・ページ内（#）は対象外。コードブロックの中は読まない。
const repo = join(__dirname, '..', '..');
const files = ['README.md', ...readdirSync(join(repo, 'docs')).filter((f) => f.endsWith('.md')).map((f) => `docs/${f}`)];

function links(src: string): string[] {
  const body = src.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  return [...body.matchAll(/!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)].map((m) => m[1]);
}

describe('README・docs の相対リンク（G-40）', () => {
  it('対象のファイルを読めている', () => {
    expect(files.length).toBeGreaterThanOrEqual(10);
  });

  it('リンクを取り出せている（0件で素通りしない・書き方の見本を拾える）', () => {
    expect(links(readFileSync(join(repo, 'README.md'), 'utf8')).length).toBeGreaterThanOrEqual(10);
    expect(links('![a](./x.png) と [b](./y.md#z) と `[c](./no.md)`')).toEqual(['./x.png', './y.md#z']);
  });

  it('相対リンク・画像がすべて実在する', () => {
    const broken: string[] = [];
    for (const f of files) {
      for (const raw of links(readFileSync(join(repo, f), 'utf8'))) {
        if (/^(https?:|mailto:|#)/.test(raw)) continue;
        const target = resolve(dirname(join(repo, f)), decodeURIComponent(raw.split('#')[0]));
        if (!existsSync(target)) broken.push(`${f} → ${raw}`);
      }
    }
    expect(broken).toEqual([]);
  });
});
