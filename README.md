# 日程調整

調整さんのような日程調整ツールです。回答者のうち一定割合（初期値80%）以上が×をつけた候補日は、自動で表示から消えます（判定は4人目の回答から）。

- 画面：このリポジトリの `index.html`（GitHub Pages で公開）
- データ保存：Google Apps Script（`gas/Code.gs`）＋ Googleスプレッドシート
- `config.js` に Apps Script のウェブアプリURL（…/exec）を書きます

## ファイル

| パス | 内容 |
| --- | --- |
| `src/app.html` | 画面の元ファイル。ここを直して `node build.js` |
| `index.html` | GitHub Pages 用（build.js が生成） |
| `config.js` | Apps Script の URL（変えたら `node build.js` で index.html に反映） |
| `gas/Code.gs` | Apps Script のコード（データ保存・API） |
| `gas/Index.html` | Apps Script だけで表示する場合の画面（build.js が生成） |
