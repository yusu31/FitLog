import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { buildManifest } from '@/lib/pwa/manifest';

// 02-10 H-20: 入口のメタ情報（アイコン・favicon・manifest・タイトルと説明）の○×を、毎回の検査にする。
// 作っていない物: OGP（共有時のプレビュー画像）・robots.txt（検索に載せるかどうかは本人の判断。docs/known-limitations.md）
const root = join(__dirname, '..');
const pub = (p: string) => join(root, 'public', p.replace(/^\//, ''));

// PNG の幅・高さ（IHDR は先頭 16 バイト目から）
const pngSize = (file: string) => {
  const b = readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
};

describe('入口のメタ情報（H-20）', () => {
  it('manifest のアイコンはすべて実在し、png は宣言した大きさと一致する', () => {
    for (const icon of buildManifest().icons ?? []) {
      expect(existsSync(pub(icon.src)), icon.src).toBe(true);
      if (icon.type === 'image/png') {
        const [w, h] = (icon.sizes ?? '').split('x').map(Number);
        expect(pngSize(pub(icon.src)), icon.src).toEqual({ w, h });
      }
    }
  });

  it('favicon.ico があり、空でない。ロゴの SVG にも名前（title）がある', () => {
    expect(statSync(join(root, 'app', 'favicon.ico')).size).toBeGreaterThan(500);
    expect(readFileSync(pub('logo.svg'), 'utf8')).toContain('<title>FitLog</title>');
  });

  it('ブラウザのタブ・ホーム画面向け: タイトル・説明・iPhone のアイコンが layout にある', () => {
    const layout = readFileSync(join(root, 'app', 'layout.tsx'), 'utf8');
    expect(layout).toMatch(/title: \{ default: "FitLog"/);
    expect(layout).toMatch(/description: ".+"/);
    expect(layout).toContain('apple: "/icons/icon-192.png"');
    expect(existsSync(pub('/icons/icon-192.png'))).toBe(true);
  });

  it('manifest の色は layout の themeColor と同じ定数から出ている', () => {
    const layout = readFileSync(join(root, 'app', 'layout.tsx'), 'utf8');
    expect(layout).toContain('themeColor: THEME_COLOR');
    expect(buildManifest().theme_color).toMatch(/^#[0-9a-f]{6}$/i);
  });
});
