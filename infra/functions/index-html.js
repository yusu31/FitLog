// CloudFront Function（viewer-request・画面の振る舞いだけ。/api/* には付けない）。cloudfront-js-2.0。
// S3 を OAC で読むと /records/ が index.html に読み替わらず、知らないパスは S3 の 403（英語の XML）がそのまま出る。
// ①末尾が / のパス・既知の画面のパス（/login のように / が無くても）→ そのフォルダの index.html
// ②ファイル（最後の区切りに . がある: /_next/…js・/icons/…png）→ そのまま
// ③知らないパス → /404.html（画面の「見つかりません」。app/not-found.tsx から書き出される）
// 画面の一覧（ROUTES）は app/**/page.tsx と同じにする（frontend/app/routes-in-sync.test.ts が突き合わせる）。
// 配信全体のエラー差し替え（custom_error_response）は API の 403・404（JSON）まで変えるので使わない（02-10 C-05）
var ROUTES = [
  '',
  'exercises',
  'friends',
  'home',
  'invite',
  'log',
  'login',
  'me',
  'me/body',
  'me/chara',
  'me/posts',
  'me/profile',
  'me/stats',
  'member',
  'notifications',
  'privacy',
  'record',
  'record-detail',
  'rest',
  'run',
  'settings',
  'settings/account',
  'settings/credits',
  'settings/group',
  'settings/help',
  'signup',
  'terms',
  'today',
];

function handler(event) {
  var request = event.request;
  var uri = request.uri;
  var last = uri.substring(uri.lastIndexOf('/') + 1);
  if (last.indexOf('.') !== -1) return request;
  var path = uri.replace(/^\/+/, '').replace(/\/+$/, '');
  if (ROUTES.indexOf(path) !== -1) {
    request.uri = path === '' ? '/index.html' : '/' + path + '/index.html';
  } else {
    request.uri = '/404.html';
  }
  return request;
}
