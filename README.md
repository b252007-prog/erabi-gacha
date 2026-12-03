# えらびガチャ

条件を選んでボタンを押すと、楽天の人気商品から1つをランダムに表示するガチャ形式のアフィリエイトサイトです。

- ふるさと納税ガチャ（ジャンル × 寄付額）
- プレゼントガチャ（相手 × 予算）
- 今日の1冊ガチャ（本のジャンル）

商品データは GitHub Actions が毎日楽天APIから取ってきて `public/data/*.json` を更新し、Cloudflare Pages が `public/` を公開します。

## はじめにやること

### 1. Cloudflare Pagesで公開する
このリポジトリを接続し、次のように設定します。公開URL（`〜.pages.dev`）を控えます。

| 項目 | 値 |
|---|---|
| ブランチ | `main` |
| ビルドコマンド | 空欄 |
| 出力ディレクトリ | `public` |

### 2. 楽天ウェブサービスでアプリを登録する
[Rakuten Developers](https://webservice.rakuten.co.jp/) でアプリを新規登録し、次の3つを控えます。

- アプリケーションID（UUID形式）
- アクセスキー（`pk_` で始まる）
- アフィリエイトID

登録画面の「許可するWebサイト」には、手順1の公開URLを入れます。

### 3. GitHubにキーを登録する
リポジトリの **Settings → Secrets and variables → Actions** で設定します。

| 種類 | 名前 | 中身 |
|---|---|---|
| Secret | `RAKUTEN_APP_ID` | アプリケーションID |
| Secret | `RAKUTEN_ACCESS_KEY` | アクセスキー |
| Secret | `RAKUTEN_AFFILIATE_ID` | アフィリエイトID |
| Variable | `SITE_URL` | 手順2で許可したサイトURL |

キーはSecretに入れるので、公開リポジトリでも他人には見えません。

### 4. 最初の更新を手動で実行する
**Actions → 商品データ更新 → Run workflow** を押します。
成功すると商品データがコミットされ、Cloudflareが自動で公開し直します。以降は毎日3時過ぎに更新されます。

## ガチャの中身を変えたいとき
`public/config/gachas.json` を編集します。

- `keyword`：楽天市場で検索するキーワード
- `booksGenreId`：楽天ブックスのジャンルID
- `budgets`：予算ボタンの金額
- `ngKeyword`：除外したい言葉

ガチャを増やすときは、`public/config/gachas.json` に項目を足し、既存のガチャページ（例：`public/present/index.html`）をコピーして `data-gacha="新しいID"` に書き換えます。

## 守ること
- 宣伝の表示（PR表記）は消さない（ステマ規制対策）
- 自動でXに大量投稿したり、ボットで拡散したりしない（楽天・X両方の規約違反になる）
- フッターの「Supported by Rakuten Developers」は残す
