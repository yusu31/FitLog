import type { Page } from '@playwright/test';

// 開発サーバーで撮る監査では、Next.js の開発用の印（右上の「N」）が「設定」リンクなどの上に重なり、
// クリックを横取りする（nextjs-portal が pointer events を止める）。写真にも写るので、監査の間だけ隠す。
export async function hideDevOverlay(page: Page) {
  await page.addInitScript(() => {
    const css = 'nextjs-portal{display:none !important}';
    const add = () => {
      const s = document.createElement('style');
      s.textContent = css;
      document.head.appendChild(s);
    };
    if (document.head) add();
    else document.addEventListener('DOMContentLoaded', add);
  });
}
