# Lume — LIGHT up every TALK.

**Lume(`/lumɛ/`)** はデジタル創作サークルUniProjectのLT大会のために作られた多機能ライブ配信アプリケーションです。

さまざまなギミックとDiscordのNitro加入に関係しない高画質のライブ配信であなたのLTを照らします。

## Deploy

### Common Steps

#### Environment Variables

環境変数のリストです。

`BETTER_AUTH_SECRET` および `LIVEKIT_API_SECRET` については後述するステップで自動生成させることができます。

また、`.env.example` は後述の Docker Compose による起動のために最適化されています。

| 変数                                    | 用途                                                                                                |
| --------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `BETTER_AUTH_URL`                       | ブラウザで開くアプリのオリジン。                                                                    |
| `BETTER_AUTH_SECRET`                    | Cookie の署名や OAuth トークン保護用の秘密値。32byte 以上のランダム値                               |
| `UNIQUE_ISSUER`                         | [Discovery](https://auth.uniproject.jp/.well-known/openid-configuration) の issuer と合わせます     |
| `UNIQUE_CLIENT_ID`                      | UniQUE のクライアント ID                                                                            |
| `UNIQUE_CLIENT_SECRET`                  | 機密クライアントのシークレット                                                                      |
| `DATABASE_URL`                          | (開発用・オプション) 開発用ホストから見た PostgreSQL の Database URL                                |
| `COMPOSE_DATABASE_URL`                  | 本番環境の PostgreSQL の Database URL                                                               |
| `POSTGRES_PASSWORD`                     | 本番用 PostgreSQL の初期パスワード。既存の DB は初期化時のパスワードを使います                      |
| `LIVEKIT_API_URL`                       | LiveKit サーバーの URL                                                                              |
| `LIVEKIT_WS_URL`                        | ブラウザ用の接続先 `ws://127.0.0.1:7880`                                                            |
| `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | LiveKit と app が共有する API キーと秘密値。`LIVEKIT_API_SECRET` については 32byte 以上のランダム値 |
| `LIVEKIT_NODE_IP`                       | WebRTC の ICE 候補として通知するホストの IP であり利用者から見た LiveKit サーバーのIPアドレス       |
| `NODECG_URL`                            | NodeCG サーバーの URL                                                                               |

### Quick Start: Use with Docker

開発は `make dev` で起動し、[http://localhost:5174](http://localhost:5174) を開きます。`.env` がなければ自動生成します。ログインには UniQUE の設定が必要です。

#### 初期設定

1. `.env` の初期値を生成する

   ```bash
   # .env.example を元に BetterAuth や LiveKit のランダムシードを生成し作成する
   # .env がすでに存在する場合は上書きされないので注意すること
   docker run --rm --user "$(id -u):$(id -g)" -v "$PWD:/app" -w /app node:24-bookworm-slim node scripts/init-env.mjs
   ```

2. OIDCの設定を `.env` に追記する。UniQUE に開発用の `http://localhost:5174/api/auth/callback/unique` と本番用の `https://<公開ホスト名>/api/auth/callback/unique` を登録します。
3. 以下から起動する環境を選ぶ。設定変更後も同じコマンドで反映できます。起動時に DB マイグレーションを実行します。

| 用途                         | コマンド         | Docker Compose で直接実行する場合                       |
| ---------------------------- | ---------------- | ------------------------------------------------------- |
| 開発                         | `make dev`       | `docker compose -f compose.dev.yaml up --build --wait`  |
| 本番へ手元のコードを反映     | `make prod`      | `docker compose -f compose.prod.yaml up --build --wait` |
| 本番へ公開済みイメージを反映 | `make prod-pull` | `docker compose up --pull always --wait`                |

#### 開発

- `src/` の編集は Vite が自動反映します。`public/` と `nodecg/graphics/` もホストのファイルを読み込みます。依存関係・マイグレーション・NodeCG 拡張の変更も監視する場合は `make dev-watch` で起動します。
- `make dev` では `.env.dev` があれば開発専用の設定として使います。Compose を直接使う場合は `docker compose --env-file .env.dev -f compose.dev.yaml …` と指定します。5173 番が空いていて既存のコールバックを使う場合は `DEV_APP_PORT=5173 make dev` で起動できます。
- 開発専用の DB は `127.0.0.1:15433`、NodeCG は `127.0.0.1:9091`、LiveKit は TCP 7890・7891 と UDP 7892 を使います。`make e2e` でブラウザテスト、`make dev-logs` でログ確認、`make dev-down` で停止できます。

#### 本番

- `make prod` は現在の作業ツリーからアプリと NodeCG をビルドします。アプリはビルド済みの `dist/` を配信します。`make prod-pull` は GitHub Container Registry の公開版を使います。`APP_TAG` と `NODECG_TAG` の既定値は `latest` です。
- 両方の本番構成は従来の `database` ボリュームを共用します。既存のディレクトリと Compose プロジェクト名を維持してください。`make prod-logs` でログを確認し、`make prod-down` でデータを残して停止できます。配信中の更新は接続が切れる場合があります。
- 外部公開時は `BETTER_AUTH_URL` と `LIVEKIT_WS_URL` を公開 URL に合わせ、HTTPS と WSS をそれぞれホストの `127.0.0.1:5173` と `127.0.0.1:7880` に転送します。`LIVEKIT_NODE_IP` は視聴者から届く IP、`LIVEKIT_MEDIA_BIND_IP` はホストで TCP 7881 と UDP 7882 を受ける IP に設定します。DB と NodeCG のポートは本番ではホストに公開しません。

## How to use

デプロイが完了した後の使い方を説明します。

> [!INFO]
> WIP

### カレンダーで大会を設定する

1. ログイン後に「カレンダー」(`/calendar`) で日付を選び、「大会を設定」から大会名と開始・終了日時を日本時間で入力します。前の大会が終了する時刻から次の予約を入れられます。
2. 予約した人がその大会の司会になります。開催前は司会が予定を編集・取り消しできます。参加者は予定の「会場を開く」から大会ごとに登壇登録できます。
3. 開始日時になったら、司会が会場で「大会を開始」を押します。終了予定時刻を過ぎても配信は続きます。次の大会を開始するには、前の司会が「大会を終了」を押してください。

開会・閉会の挨拶は「配信に参加」して「司会マイクをオン」を押すだけで話せます。登壇登録や画面共有は不要です。挨拶が終わったら「司会マイクをオフ」を押してください。司会の権限は大会ごとに切り替わります。

「会場」には開催中の大会、または次に予定されている大会が表示されます。どちらもないときは、以前に司会を務めた人も含めて誰も司会になりません。`pnpm host list` で開催中・開催予定の大会と司会を確認できます。

旧版から更新する場合は、カレンダーに登録していない大会を先に終了してください。移行時に旧会場の開催中フラグが解除されます。

<!--もっとわかりやすく簡潔に書きたい by @yuito-it -->

[トップページ](http://localhost:5173/) からはログイン済みなら会場、未ログインならログイン画面に移動します。各画面の URL は毎回同じです。視聴専用の `/view` はログイン不要です。`/venue`、`/live` を直接開いた場合は、ログイン後にその画面へ戻ります。

| 画面     | URL                                     | できること                                                                     |
| -------- | --------------------------------------- | ------------------------------------------------------------------------------ |
| ログイン | [`/login`](http://localhost:5173/login) | UniQUE でログイン                                                              |
| 会場     | [`/venue`](http://localhost:5173/venue) | 大会情報と登壇リストの確認・管理、登壇登録・編集                               |
| 配信     | [`/live`](http://localhost:5173/live)   | 開催前の待機、登壇登録・編集、配信への参加、発表・進行、コメント・リアクション |
| 視聴専用 | [`/view`](http://localhost:5173/view)   | ログイン不要。映像・音声、大会名、コメントの弾幕とリアクションを全画面で表示   |

配信参加中に会場へ移動したり、登壇登録・編集のダイアログを開いたりしても音声・画面共有は継続します。配信状態はページ上部で確認できます。切断するには「退室」を押してください。ブラウザを再読み込みした場合は「配信」から再入室してください。

## UniQUE でログインする

1. [UniQUE](https://github.com/UniPro-tech/unique) の管理者に OIDC クライアントの登録を依頼します。リダイレクト URI は **`http://localhost:5173/api/auth/callback/unique`** です。末尾にスラッシュは付けません。
2. Authorization Code Flow、PKCE（S256）、スコープ `openid profile email` を使用します。機密クライアントでは `client_secret_post`、公開クライアントでは `none` を使用します。
3. `.env` に発行された ID と、必要な場合はシークレットを記入し、起動後に「UniQUEでログイン」を押します。初回ログイン時にユーザーが作成されます。

[UniQUE の OIDC サンプル](https://github.com/UniPro-tech/UniQUE/tree/main/dev/oidc-client) と [Better Auth Generic OAuth](https://better-auth.com/docs/plugins/generic-oauth) を参照してください。OIDC Discovery でエンドポイントと公開鍵の場所を取得します。ログインには Cookie と PostgreSQL 上のセッションを使用します。

## 司会を設定する

対象者に一度ログインしてもらい、一覧の `id` を指定します。UniQUE の表示名やメールアドレスは引数に使いません。

```sh
docker compose exec app pnpm host list
docker compose exec app pnpm host grant <ユーザーID>
docker compose exec app pnpm host revoke <ユーザーID>
```

司会権限は PostgreSQL の `user.is_host` に保存されます。権限変更は接続中の参加者にも反映されます。操作ボタンが切り替わるまで数秒かかることがあります。

## 大会の進め方

司会は会場上部の大会名の横にある鉛筆ボタンから、開催前・開催中に大会名を編集できます。1 行 80 文字以内で入力して「保存する」を押すと、参加者の会場の見出しとブラウザのタブに反映されます。初期値は「UniProject LT大会」です。

1. ブラウザの別プロファイルで異なるアカウントにログインします。同じアカウントから同時に入室すると先の接続が切れます。
2. 会場または配信画面の登壇リストで「登壇登録」を押し、タイトルを1行で記入します。概要と HTTP/HTTPS リンクは任意です。リンクにはユーザー名やパスワードを含めないでください。同じ人が複数件登録できます。自分の未発表の登録は鉛筆ボタンから編集できます。司会は矢印で順番を変えられます。
3. 司会が「大会を開始」を押します。各自「配信」を開き、「配信に参加」で入室します。開催中の飛び入り登録も可能です。
4. 司会が「指名する」を押します。本人は「画面を確認」「マイクを確認」で共有対象と入力レベルを確認し、「発表を開始」でプレビュー中のトラックを公開します。確認を省いて開始後に共有することもできます。
5. 画面共有の停止や退室だけでは発表は終了しません。再入室後は必要に応じて共有とマイクをオンにします。本人の「発表を終了」または司会の「強制終了」で交代できます。司会自身の発表後もオンにしていたマイクは継続します。
6. 「大会を終了」の確認を承認すると Room を閉じ、登壇リストとコメントを削除し、大会名を初期値に戻します。ユーザー、ログインセッション、司会権限は残ります。次回も同じ URL で開催できます。

### 視聴専用画面と NodeCG

[`/view`](http://localhost:5173/view) を直接開くか、ログイン画面で「ログインせずに視聴する」、配信ページで「配信画面だけを開く」を押します。開催前は大会名を表示して待機し、大会が始まると自動で入室します。音声が出ない場合は、ブラウザでこのサイトの音声の自動再生が許可されているか確認してください。

**この URL へアクセスできる人は誰でも視聴できます。** ログイン中でも視聴専用タブごとに独立した受信専用の接続を使い、参加人数にも加算されます。司会・登壇用タブと併用できます。画面共有・マイク操作、コメントやリアクションの送信には `/live` へのログインが必要です。

- 大会名は映像の左上に表示され、司会が編集すると追従します。視聴開始後の弾幕は司会も含めて黒い縁取りの白い太字で、右から左へ約 4 秒で流れます。長文は読みやすいように速度を制限します。拍手などは LiveKit から直接受け取ります。
- 公開用 API は登壇リストやコメント履歴を返しません。発表中のタイトルと、弾幕用に直近 10 秒のコメントの ID・本文を取得できます。LiveKit では、会員の表示名や会員 ID を渡さず、大会ごとの識別子を使います。
- Compose が [NodeCG](https://www.nodecg.dev/docs/concepts-and-terminology/) を起動します。アプリのサーバーは [NodeCG の静的マウント](https://www.nodecg.dev/docs/mounts/) の HTML・CSS・JS だけを中継します。視聴者は 9090 の転送不要です。コメント本文は `/view` から同じタブ内のグラフィックに渡し、NodeCG には保存しません。
- 弾幕は常時オンです。アプリのサーバーは [NodeCG のカスタムルート](https://www.nodecg.dev/docs/custom-routes/) で稼働状態を確認し、NodeCG に接続できないときは公開用 API からコメント本文を返しません。映像・音声はそのまま視聴できます。
- `package.json` の `nodecg` が [バンドルの定義](https://www.nodecg.dev/docs/manifest/) です。バンドルの定義や `nodecg/` 内のファイルを変更した場合は、`docker compose up -d --build nodecg` を実行して変更を反映します。

### LiveKit の接続

Compose はホストのループバックだけにポートを公開します。シグナリングは TCP 7880、メディアは UDP 7882 または TCP 7881 を利用します。ホストのブラウザは `livekit` という Docker 内部の名前を解決できないため、内部 API とブラウザの URL を分けています。

画面共有対応のデスクトップブラウザでマイクと画面収録を許可してください。`/live` で音声の自動再生がブロックされた場合は「音声を再生する」を押します。

#### 別の PC から SSH や VS Code Remote で試す

ブラウザの `127.0.0.1` は手元の PC を指します。既定の設定では、次の TCP ポートを Docker ホストから手元の **同じ番号** に転送します。VS Code では「ポート」タブでローカル側の番号も確認してください。

| ポート | 用途                 | 転送できていないときの症状                             |
| ------ | -------------------- | ------------------------------------------------------ |
| 5173   | アプリ               | 会場が開かない                                         |
| 7880   | LiveKit の WebSocket | 「配信に参加」で `ERR_CONNECTION_REFUSED` が出る       |
| 7881   | WebRTC の TCP 接続   | WebSocket はつながるが、配信への接続がタイムアウトする |

SSH を使う場合は `user@docker-host` を接続先に置き換え、手元の PC で実行します。既に転送済みのポートは該当する `-L` の行を省きます。

```sh
ssh -N -o ExitOnForwardFailure=yes \
  -L 127.0.0.1:5173:127.0.0.1:5173 \
  -L 127.0.0.1:7880:127.0.0.1:7880 \
  -L 127.0.0.1:7881:127.0.0.1:7881 \
  user@docker-host
```

手元のブラウザで [LiveKit](http://127.0.0.1:7880/) に `OK` が表示されたら、開催中に[配信画面](http://localhost:5173/live)で「配信に参加」を押します。`OK` で確認できるのは 7880 の疎通までです。SSH の `-L` では UDP 7882 を転送できないため、映像・音声には TCP 7881 を使用します。

SSH 転送を使わずネットワーク越しに公開する場合は HTTPS/WSS と到達可能な ICE 候補、ポート設定が必要です。[LiveKit のポート設定](https://docs.livekit.io/transport/self-hosting/ports-firewall/)も参照してください。

## コマンド

```sh
docker compose exec app pnpm typecheck
docker compose exec app pnpm lint
docker compose exec app pnpm format
docker compose exec app pnpm test
docker compose exec app pnpm build

# src/server/schema.ts の変更後に SQL を生成し、内容を確認してから適用
docker compose exec app pnpm db:generate
docker compose exec app pnpm db:migrate

# 通常の Compose 起動後、Playwright 用コンテナでテスト
docker compose -f compose.yaml -f compose.test.yaml run --build --rm e2e
```

生成した SQL とメタデータは `drizzle/` に置きます。初回のマイグレーションで会場を 1 行作成します。Vitest の DB テストと Playwright はテストごとに一時 DB を作成します。DB 作成権限のある開発用 PostgreSQL を使ってください。`DATABASE_URL` がないときは Vitest の DB テストのみスキップします。

Playwright は別ポートでアプリとテスト用 OIDC プロバイダーを起動し、ログインした 3 人と未ログインの視聴者、仮想マイク・画面、実際の LiveKit と NodeCG を使います。弾幕の表示をオンにして実行してください。実際の UniQUE アカウントは不要です。ホストに Node.js 24 と pnpm を用意する場合は、ホストから接続可能な DB・LiveKit・NodeCG の環境変数を設定し、`pnpm exec playwright install chromium` 後に `pnpm test:e2e` でも実行できます。

-->

## Lisence

このプロジェクトは Apache-2.0 ライセンスのもと公開されています。
特記のない限り、このリポジトリ上にアップロードされたすべてのファイルは、これによってライセンスされるものとします。
詳しくは、[LISENCE](./LICENSE) をご覧ください。

## Credits

### Core Contributors :tada:

- [@ayane0857](https://github.com/ayane0857) - Lead Maintainer

### [Twemoji](https://github.com/jdecked/twemoji)

Emoji for everyone. A simple library that provides standard Unicode emoji support across all platforms by Twitter.

Copyrights:

```text
Copyright (c) 2022–present Jason Sofonia & Justine De Caires<br/>
Copyright (c) 2014–2021 Twitter
```

### [NodeCG](https://github.com/nodecg/nodecg)

NodeCG is a broadcast graphics framework and application. It enables you to write complex, dynamic broadcast graphics using the web platform.

### [LiveKit](https://github.com/livekit/livekit)

LiveKit is an open source platform for building voice, video, and physical AI agents. This repository is the LiveKit server: a scalable, distributed WebRTC SFU that moves realtime audio, video, and data between people, devices, and AI models.
