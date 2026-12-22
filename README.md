# 日程調整

調整さんのような日程調整ツールです。回答者のうち一定割合（初期値80%）以上が×をつけた候補日は、自動で表示から消えます（判定は4人目の回答から）。

- 画面：このリポジトリの `index.html`（GitHub Pages で公開）
- データ保存：Google Apps Script（`gas/Code.gs`）＋ Googleスプレッドシート
- `config.js` に Apps Script のウェブアプリURL（…/exec）を書きます

## 主な機能

- 候補日の追加（1日ずつ／期間と曜日でまとめて）、時刻は15分刻み
- ○△×で回答（まとめて選択あり）、都合のいい場所・食べ物・お酒も記入
- ×が多い候補日の自動非表示、いちばん集まれる日の表示
- LINEで送る、主催者用リンク（設定・決定・削除は主催者だけ）
- 日程の決定とGoogleカレンダーへの追加
- 回答があったら主催者（Apps Scriptの持ち主）にメール
- 回答は記入した本人だけが変更できる（端末に保存した鍵／変更用リンク）。主催者は削除のみ可能

## ファイル

| パス | 内容 |
| --- | --- |
| `src/app.html` | 画面の元ファイル。ここを直して `node build.js` |
| `index.html` | GitHub Pages 用（build.js が生成） |
| `config.js` | Apps Script の URL（変えたら `node build.js` で index.html に反映） |
| `gas/Code.gs` | Apps Script のコード（データ保存・API） |
| `og.png` | LINEなどで共有したときのプレビュー画像 |
| `gas/Index.html` | Apps Script だけで表示する場合の画面（build.js が生成） |
