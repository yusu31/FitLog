// CloudFront Function（画面の振る舞いだけ。/api/* には付けない）。cloudfront-js-2.0。同じファイルを viewer-request と viewer-response の2つの関数に使う（event.context.eventType で分ける）。
// S3 を OAC で読むと /records/ が index.html に読み替わらず、知らないパスは S3 の 403（英語の XML）がそのまま出る。
// ①末尾が / のパス・既知の画面のパス（/login のように / が無くても）→ そのフォルダの index.html
// ②ファイル（最後の区切りに . がある: /_next/…js・/icons/…png）→ そのまま
// ③知らないパス → /404.html（画面の「見つかりません」。app/not-found.tsx から書き出される）
// ④応答（viewer-response）: ③の画面を返すときだけ、HTTP の状態を 404 にする（読み替えただけだと S3 の 200 のままで、検索や自動確認から「存在するページ」に見える＝soft 404。02-10 #583）。
//    判定は、元の URL でも読み替えた後の URL でも同じ結果になる作り（ファイル以外で、ROUTES に無いか、/404.html）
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

// 知らない画面のパスか。ファイル（最後の区切りに . がある）は /404.html だけが「知らない」側。それ以外は ROUTES に無ければ知らない
function isUnknown(uri) {
  var last = uri.substring(uri.lastIndexOf('/') + 1);
  if (last.indexOf('.') !== -1) return uri === '/404.html';
  var path = uri.replace(/^\/+/, '').replace(/\/+$/, '');
  return ROUTES.indexOf(path) === -1;
}

function handler(event) {
  if (event.context && event.context.eventType === 'viewer-response') {
    var response = event.response;
    if (isUnknown(event.request.uri)) {
      response.statusCode = 404;
      response.statusDescription = 'Not Found';
    }
    return response;
  }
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
