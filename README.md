# まつりつくば POS

まつりつくば出店用の、スマホ向けPOS・売上進捗管理アプリです。Firebaseを使い、複数端末の会計と進捗をリアルタイム同期します。

## GitHub Pagesで公開する

このREADMEと同じ場所にあるファイルを、GitHubリポジトリ `matsuri-tsukuba-pos` の一番上へアップロードします。

必要な配置:

```text
matsuri-tsukuba-pos/
├── index.html
├── app.js
├── style.css
├── manifest.json
├── service-worker.js
└── README.md
```

GitHubのリポジトリで `Settings` → `Pages` を開き、`Build and deployment` の `Source` を `Deploy from a branch` にします。Branchは `main`、フォルダは `/(root)` を選んで保存します。

公開URL:

`https://numaharru.github.io/matsuri-tsukuba-pos/`

## 使う前の注意

- 売上データはFirebaseへ保存され、同じURLを開いた端末間で同期されます。
- 端末ごとに異なる注文番号が発行されます。
- 通信が切れた会計は端末内に一時保存され、通信復旧後に同期されます。
- 本番前にテスト会計、取消、CSV保存、オフライン起動を確認してください。
- 本番開始前にテストデータを削除してください。
- Firebase障害などに備え、定期的なCSV保存も推奨します。
