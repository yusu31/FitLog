// キャラ素材の作者・ライセンス（F-33・S-34）。正本は public/characters/CREDITS.md（同じ内容を画面用に写したもの）。
// 各部品は複数のライセンスから選べ、帰属表示だけが条件のもの（OGA-BY・CC-BY・CC0）を選んでいる
export const CREDIT_SOURCE_URL = 'https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator';

export const CREDIT_PARTS: { part: string; license: string; authors: string }[] = [
  { part: 'body/bodies/female', license: 'OGA-BY 3.0', authors: 'Benjamin K. Smith (BenCreating), Durrani, ElizaWy, Evert, Johannes Sjölund (wulax), Matthew Krohn (makrohn), MuffinElZangano, Pierre Vigier (pvigier), Stephen Challener (Redshrike), TheraHedwig, bluecarrot16' },
  { part: 'body/bodies/male', license: 'OGA-BY 3.0', authors: 'Benjamin K. Smith (BenCreating), Durrani, Eliza Wyatt (ElizaWy), Evert, JaidynReiman, Johannes Sjölund (wulax), MuffinElZangano, Stephen Challener (Redshrike), TheraHedwig, bluecarrot16' },
  { part: 'feet/shoes/basic/male', license: 'OGA-BY 3.0', authors: 'JaidynReiman, Johannes Sjölund (wulax), bluecarrot16' },
  { part: 'feet/shoes/basic/thin', license: 'OGA-BY 3.0', authors: 'JaidynReiman, Joe White, Johannes Sjölund (wulax)' },
  { part: 'hair/buzzcut/adult', license: 'OGA-BY 3.0', authors: 'ElizaWy' },
  { part: 'hair/natural/adult', license: 'CC0', authors: 'ElizaWy, bluecarrot16' },
  { part: 'hair/parted_side_bangs/adult', license: 'OGA-BY 3.0+', authors: 'JaidynReiman' },
  { part: 'hair/plain/adult', license: 'OGA-BY 3.0', authors: 'JaidynReiman, Joe White, Manuel Riecke (MrBeast)' },
  { part: 'hair/spiked/adult', license: 'CC-BY 4.0', authors: 'kcilds/Rocetti/Eredah' },
  { part: 'head/heads/human/female', license: 'OGA-BY 3.0', authors: 'Benjamin K. Smith (BenCreating), Stephen Challener (Redshrike), bluecarrot16' },
  { part: 'head/heads/human/male', license: 'OGA-BY 3.0', authors: 'Benjamin K. Smith (BenCreating), Stephen Challener (Redshrike), bluecarrot16' },
  { part: 'legs/shorts/shorts/male', license: 'OGA-BY 3.0', authors: 'Bluecarrot16, ElizaWy, JaidynReiman, Johannes Sjölund (wulax), Stephen Challener (Redshrike)' },
  { part: 'legs/shorts/shorts/thin', license: 'OGA-BY 3.0', authors: 'ElizaWy, JaidynReiman, Johannes Sjölund (wulax), Stephen Challener (Redshrike)' },
  { part: 'torso/clothes/shortsleeve/tshirt/female', license: 'OGA-BY 3.0', authors: 'ElizaWy, JaidynReiman, Johannes Sjölund (wulax), Stephen Challener (Redshrike)' },
  { part: 'torso/clothes/shortsleeve/tshirt/male', license: 'OGA-BY 3.0', authors: 'ElizaWy, JaidynReiman, Johannes Sjölund (wulax), Stephen Challener (Redshrike)' },
  { part: 'arms/wrists/cuffs/male', license: 'OGA-BY 3.0', authors: 'bluecarrot16, JaidynReiman' },
  { part: 'arms/wrists/cuffs/thin', license: 'OGA-BY 3.0', authors: 'bluecarrot16, JaidynReiman' },
  { part: 'facial/glasses/halfmoon/adult', license: 'OGA-BY 3.0', authors: 'ElizaWy' },
  { part: 'hat/cloth/bandana/adult', license: 'OGA-BY 3.0', authors: 'Matthew Krohn (makrohn), JaidynReiman, Marcel van de Steeg (MadMarcel)' },
  { part: 'hat/cloth/bandana2/adult', license: 'OGA-BY 3.0', authors: 'Napsio (Vitruvian Studio), JaidynReiman, Michael Whitlock (bigbeargames), Matthew Krohn (makrohn), Marcel van de Steeg (MadMarcel)' },
  { part: 'hat/headband/thick/adult', license: 'OGA-BY 3.0+', authors: 'JaidynReiman' },
  { part: 'hat/headband/tied/adult', license: 'OGA-BY 3.0', authors: 'Nila122' },
];

// キャラ以外の素材（02-10 G-05）。作者表示が条件でない物（Unlicense・パブリックドメイン）も、出どころが分かるように載せる
export const OTHER_CREDITS: readonly { what: string; source: string; license: string; url: string }[] = [
  { what: '種目の写真（開始・終了の姿勢）', source: 'yuhonas/free-exercise-db', license: 'Unlicense', url: 'https://github.com/yuhonas/free-exercise-db' },
  { what: '地図（ランの道のり・日本縦断）', source: 'OpenFreeMap／© OpenMapTiles／© OpenStreetMap contributors／Natural Earth', license: 'ODbL（地図データ）・Natural Earth はパブリックドメイン', url: 'https://www.openstreetmap.org/copyright' },
  { what: '数字の字', source: 'Barlow Condensed（Jeremy Tribby）', license: 'SIL Open Font License 1.1', url: 'https://github.com/jpt/barlow' },
  { what: 'アイコン', source: 'Lucide', license: 'ISC License', url: 'https://lucide.dev/license' },
];
