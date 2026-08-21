# まつりつくば POS

まつりつくば出店用の、iPad横向きでのレジ操作を中心にしたPOS・売上進捗管理アプリです。Firebaseを使い、複数端末の会計と進捗をリアルタイム同期します。

## レジ画面

- 9商品を3×3に配置し、右側で注文数量を調整できます。
- 「現金ぴったり」と「PayPay」は1タップで会計を完了します。
- 「現金・お釣り」だけ預かり金額と釣銭を表示します。
- 注文内の商品ごとに100円引き、200円引き、半額、任意価格を設定できます。値引きはその会計だけに適用されます。
- 会計直後は6.5秒間、直前の会計を取り消せます。
- ヘッダーでオフライン、未同期件数、同期中、同期完了を確認できます。
- iPadのホーム画面から起動すると、横向きの全画面表示を利用できます。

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
