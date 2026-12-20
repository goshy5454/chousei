// src/app.html から Apps Script 用と静的サイト用の2つを作る
const fs=require('fs'),path=require('path');
const src=fs.readFileSync(path.join(__dirname,'src/app.html'),'utf8');
const SITE='https://goshy5454.github.io/chousei/';
const OGP=['<meta property="og:type" content="website">','<meta property="og:site_name" content="日程調整">','<meta property="og:title" content="日程調整 — 都合を入力してください">','<meta property="og:description" content="候補日の○△×を入れるだけ。ログイン不要です。">','<meta property="og:image" content="'+SITE+'og.png">','<meta property="og:url" content="'+SITE+'">','<meta name="twitter:card" content="summary_large_image">','<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 28 28%22%3E%3Crect x=%222%22 y=%224%22 width=%2224%22 height=%2222%22 rx=%226%22 fill=%22%232f5bff%22/%3E%3Crect x=%222%22 y=%224%22 width=%2224%22 height=%227%22 rx=%223%22 fill=%22%2315171c%22/%3E%3Ccircle cx=%229%22 cy=%2218%22 r=%222.4%22 fill=%22white%22/%3E%3C/svg%3E">'].join('\n');
const fill=(m)=>src.replace(/<!--(HEAD|INIT|KEY|BASE|HOME|API)-->/g,(_,k)=>m[k]);
// config.js を先に用意する
if(!fs.existsSync(path.join(__dirname,'config.js')))fs.writeFileSync(path.join(__dirname,'config.js'),'// Apps Script の「ウェブアプリ」URL（…/exec）を入れる\nwindow.CHOUSEI_API = "";\n');
fs.writeFileSync(path.join(__dirname,'gas/Index.html'),fill({HEAD:'<base target="_top">',INIT:'<?= initialEvent ?>',KEY:'<?= initialKey ?>',BASE:'<?= baseUrl ?>',HOME:'<?= baseUrl ?>',API:''}));
fs.writeFileSync(path.join(__dirname,'index.html'),fill({HEAD:'<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n<title>日程調整</title>\n<meta name="description" content="候補日を並べてURLを送るだけの日程調整。×が多い日は自動で消えます。">\n'+OGP,INIT:'',KEY:'',BASE:'',HOME:'./',API:'<script>'+fs.readFileSync(path.join(__dirname,'config.js'),'utf8').replace(/</g,'\\u003c')+'</script>'}));
console.log('built');
