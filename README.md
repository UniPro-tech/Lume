# Lume — LIGHT up every TALK.

**Lume(`/lumɛ/`)** はデジタル創作サークルUniProjectのLT大会のために作られた多機能ライブ配信アプリケーションです。
さまざまなギミックとDiscordのNitro加入に関係しない高画質のライブ配信であなたのLTを照らします。

## ローカルで起動する

Docker と Docker Compose v2 以降が必要です。Node.js と pnpm はコンテナ内で動きます。初回は次のコマンドで `.env` を作成します。Better Auth と LiveKit の秘密値は別々に生成されます。

```sh
docker run --rm --user "$(id -u):$(id -g)" -v "$PWD:/app" -w /app node:24-bookworm-slim node scripts/init-env.mjs
# .env に UniQUE の設定を記入
docker compose up --build
```

ホストに Node.js 24 があれば `node scripts/init-env.mjs` でも作成できます。既に `.env` がある場合は作成コマンドを省き、不足している項目だけ補ってください。スクリプトは既存のファイルを上書きしません。起動時に依存関係の確認とマイグレーションを実行します。ソースの変更は Vite の HMR で反映されます。UniQUE 未設定でもログイン画面と視聴専用画面を開けます。

```sh
docker compose logs -f app
docker compose down
```

PostgreSQL のデータは名前付きボリュームに残ります。`.env` の変更後は `docker compose up -d --build` で設定を反映してください。

## 画面と URL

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

### 環境変数

| 変数                                    | 用途                                                                                                                                 |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `BETTER_AUTH_URL`                       | ブラウザで開くアプリのオリジン。既定は `http://localhost:5173`                                                                       |
| `BETTER_AUTH_SECRET`                    | Cookie の署名や OAuth トークン保護用の秘密値                                                                                         |
| `UNIQUE_ISSUER`                         | 既定は `https://auth.uniproject.jp`。[Discovery](https://auth.uniproject.jp/.well-known/openid-configuration) の issuer と合わせます |
| `UNIQUE_CLIENT_ID`                      | UniQUE のクライアント ID                                                                                                             |
| `UNIQUE_CLIENT_SECRET`                  | 機密クライアントのシークレット。公開クライアントでは空欄                                                                             |
| `DATABASE_URL`                          | ホスト上の Drizzle Kit 用。Compose の PostgreSQL に `127.0.0.1:15432` で接続します                                                   |
| `COMPOSE_DATABASE_URL`                  | app・E2E コンテナ内で `DATABASE_URL` に設定する接続 URL。接続先は `db:5432`                                                          |
| `LIVEKIT_API_URL`                       | サーバー SDK 用の内部 URL `http://livekit:7880`                                                                                      |
| `LIVEKIT_WS_URL`                        | ブラウザ用の接続先 `ws://127.0.0.1:7880`                                                                                             |
| `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | LiveKit と app が共有する API キーと秘密値                                                                                           |
| `LIVEKIT_NODE_IP`                       | WebRTC の ICE 候補として通知するホストの IP。ローカルでは `127.0.0.1`                                                                |
| `NODECG_URL`                            | アプリから NodeCG への内部接続先。Compose では既定で `http://nodecg:9090`                                                            |
| `RES_OPTIONS`                           | 任意。Docker 内で DNS がタイムアウトする場合は `use-vc` で TCP を試せます                                                            |

`.env` は Git 管理外です。手動で作成する場合や旧サンプルの秘密値を使っている場合は、`BETTER_AUTH_SECRET` と `LIVEKIT_API_SECRET` にそれぞれ別のランダム値を設定してください。例えば `docker run --rm node:24-bookworm-slim node -p 'require("node:crypto").randomBytes(32).toString("hex")'` を 2 回実行して生成できます。

## Drizzle Studio で DB を確認する

Compose 起動後に次のコマンドで Studio を起動し、[Drizzle Studio](https://local.drizzle.studio/) を開きます。Studio から実際の開発用 DB を編集できるため、使い終わったら停止してください。

```sh
docker compose run --rm -d --no-deps --name lt-live-studio -p 127.0.0.1:4983:4983 app pnpm db:studio --host 0.0.0.0
# 停止する
docker stop lt-live-studio
```

ホストに Node.js と pnpm がある場合は、上のコンテナを停止した状態で `pnpm db:studio` または `pnpm exec drizzle-kit studio` でも起動できます。停止は Ctrl+C です。

`getaddrinfo EAI_AGAIN db` が出た場合、ホスト上で Docker 内部の名前を使っていないか確認してください。以前の `.env` を使う場合は、DB 関連の行だけを以下に更新し、`docker compose up -d` の後に Studio を再起動してください。

```dotenv
DATABASE_URL=postgresql://lume:lume@127.0.0.1:15432/lume
COMPOSE_DATABASE_URL=postgresql://lume:lume@db:5432/lume
```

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
- アプリのサーバーが [NodeCG のカスタムルート](https://www.nodecg.dev/docs/custom-routes/) から弾幕の表示設定を読み取ります。設定がオフのときや NodeCG に接続できないときは、公開用 API からコメント本文を返しません。映像・音声はそのまま視聴できます。
- [NodeCG ダッシュボード](http://127.0.0.1:9090/dashboard/) の「Lume 配信画面」で「弾幕を表示する」を切り替えると、すべての視聴専用画面に反映されます。ダッシュボードはローカル開発用で、UniQUE 認証の対象外です。外部に公開せず、別 PC から管理するときだけ 9090/TCP も手元に転送してください。
- `package.json` の `nodecg` が [バンドルの定義](https://www.nodecg.dev/docs/manifest/) です。定義や `nodecg/extension.js` を変更したら `docker compose restart nodecg` を実行します。旧構成から更新する場合は `docker compose up -d --build` で拡張機能のマウントを反映します。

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

## 構成と変更箇所

TypeScript strict、Node.js 24、pnpm の単一パッケージです。TanStack Start、React、Vite、TanStack Router を使い、TanStack Query から Server Functions を呼びます。DB は PostgreSQL と Drizzle ORM、入力検証は Zod、整形・静的検査は Biome を使います。

UI は [Base UI](https://base-ui.com/react/overview/quick-start) のダイアログ、入力欄、セレクト、ボタンと [Tailwind CSS 4](https://tailwindcss.com/docs/installation/using-vite) で実装しています。`@tailwindcss/vite` が開発時とビルド時に CSS を生成します。画面ごとのレイアウトは各コンポーネントの `className` で変更できます。共通の色、フォント、画面幅の切り替え、拍手のアニメーションは `src/style.css` の `@theme` にまとめています。

| ファイル                                                        | 役割                                                            |
| --------------------------------------------------------------- | --------------------------------------------------------------- |
| `src/routes/index.tsx`, `login.tsx`                             | トップページの転送、ログイン後の遷移                            |
| `src/routes/_hall/route.tsx`                                    | 認証確認、画面共通のナビゲーション・開催操作、配信接続の維持    |
| `src/routes/_hall/venue.tsx`, `live.tsx`                        | 会場・配信の各画面                                              |
| `src/routes/view.tsx`, `src/components/ViewStream.tsx`          | 視聴専用画面の待機表示と開催中の配信接続                        |
| `src/components/Media.tsx`, `Danmaku.tsx`                       | 共通の映像・音声とリアクション、弾幕へのデータ受け渡し          |
| `nodecg/graphics/`, `nodecg/dashboard/`, `nodecg/extension.js`  | 弾幕の配置・アニメーション、表示設定と設定の読み取り用 API      |
| `src/server/nodecg.ts`, `src/routes/bundles.lume.view.$file.ts` | 弾幕の表示設定の確認と静的ファイルの中継                        |
| `src/style.css`                                                 | Tailwind CSS のテーマ、ボタン・入力欄・パネルなどの共通スタイル |
| `src/components/Account.tsx`, `EventName.tsx`                   | ログイン・ログアウト、大会名の編集                              |
| `src/components/TalkList.tsx`, `TalkDialog.tsx`                 | 会場・配信共通の登壇リスト、登壇登録・編集・進行                |
| `src/components/Stage.tsx`, `Comments.tsx`                      | 配信画面、機器操作、拍手、コメント                              |
| `src/hooks/useVenue.ts`                                         | 開催前 5 秒、開催中 2 秒のポーリング。新着コメントは毎秒取得    |
| `src/hooks/useRoom.ts`, `useDevices.ts`, `useReactions.ts`      | LiveKit 接続、ローカルプレビュー、リアクションの送受信          |
| `src/model.ts`, `src/api.ts`                                    | Zod スキーマ、Server Functions とセッション確認                 |
| `src/server/auth.ts`, `src/routes/api/auth/$.ts`                | Better Auth と UniQUE                                           |
| `src/server/venue.ts`, `livekit.ts`, `schema.ts`                | 大会進行、Room と配信権限、DB 定義                              |

大会の更新時は会場の行をロックし、指名済み・発表中の枠を DB の部分ユニークインデックスでも一つに制限します。大会ごとに内部 Room 名を変え、以前のタブからの操作を拒否します。`/view` の入室トークンは受信専用です。`/live` の入室トークンは視聴・データ送信を許可し、接続時・再接続時と発表の開始・終了時にサーバーが配信権限を更新します。リアクションは LiveKit の Lossy Data Packets で送り、直前の発表者を次の発表開始まで表示します。履歴や集計は保存しません。

リアクションの絵文字には Twitter とコントリビューターによる [Twemoji](https://github.com/jdecked/twemoji)（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）の SVG を使用しています。
