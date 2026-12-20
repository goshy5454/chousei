// src/app.html から Apps Script 用と静的サイト用の2つを作る
const fs=require('fs'),path=require('path');
const src=fs.readFileSync(path.join(__dirname,'src/app.html'),'utf8');
const fill=(m)=>src.replace(/<!--(HEAD|INIT|BASE|HOME|API)-->/g,(_,k)=>m[k]);
// config.js を先に用意する
if(!fs.existsSync(path.join(__dirname,'config.js')))fs.writeFileSync(path.join(__dirname,'config.js'),'// Apps Script の「ウェブアプリ」URL（…/exec）を入れる\nwindow.CHOUSEI_API = "";\n');
fs.writeFileSync(path.join(__dirname,'gas/Index.html'),fill({HEAD:'<base target="_top">',INIT:'<?= initialEvent ?>',BASE:'<?= baseUrl ?>',HOME:'<?= baseUrl ?>',API:''}));
fs.writeFileSync(path.join(__dirname,'index.html'),fill({HEAD:'<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n<title>日程調整</title>\n<meta name="description" content="候補日を並べてURLを送るだけの日程調整。×が多い日は自動で消えます。">',INIT:'',BASE:'',HOME:'./',API:'<script>'+fs.readFileSync(path.join(__dirname,'config.js'),'utf8').replace(/</g,'\\u003c')+'</script>'}));
console.log('built');
