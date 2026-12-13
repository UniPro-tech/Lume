# Lume - LIGHT up every TALK.

**Lume(`/lumɛ/`)** はデジタル創作サークルUniProjectのLT大会のために作られた多機能ライブ配信アプリケーションです。さまざまなギミックとDiscordのNitro加入に関係しない高画質のライブ配信であなたのLTを照らします。

UniQUE でログインし、固定の1ルームで音声通話と画面共有を行うブラウザーアプリです。参加者は通話中に自由に入退室でき、同時接続数は実行環境の処理能力に依存します。

- `frontend/` は Vite、React、TypeScript の pnpm ワークスペースです。
- `backend/` は Go、Gin、inLive SFU を使います。WebSocket でルーム状態とシグナリングを同期し、WebRTC で音声と画面を転送します。ユーザー、セッション、権限、マイク設定は PostgreSQL に保存します。

## ローカル起動

Go 1.26 以降、Node.js 22.12 以降、pnpm、PostgreSQL が必要です。

1. PostgreSQL に `lt_live` データベースを作成します。
2. `cp .env.example .env` を実行し、`DATABASE_URL` と UniQUE のクライアント情報を設定します。UniQUE のクライアントに `http://localhost:5173/api/auth/callback` をリダイレクト URI として登録します。`APP_ORIGIN` を変更する場合はリダイレクト URI のオリジンも合わせます。
3. リポジトリのルートでバックエンドを起動します。起動時に goose がマイグレーションを適用します。

   ```bash
   set -a
   source .env
   set +a
   go -C backend run .
   ```

4. 別のターミナルでフロントエンドを起動し、`http://localhost:5173` を開きます。Vite が `/api` の HTTP と WebSocket を Go に中継します。

   ```bash
   pnpm install
   pnpm dev
   ```

ビルドと Go のチェックは `pnpm build`、`go -C backend test ./...`、`go -C backend vet ./...` で実行できます。

## バックエンドの構成

| パス | 処理 |
| --- | --- |
| `backend/main.go` | 設定を読み込み、PostgreSQL・UniQUE・ルームを接続して HTTP サーバーを起動 |
| `backend/internal/httpapi` | Gin のルーティング、ログイン・ログアウト、ユーザー設定 |
| `backend/internal/unique` | UniQUE の OIDC Discovery、トークン検証・失効 |
| `backend/internal/store` | PostgreSQL への読み書きと goose のマイグレーション |
| `backend/internal/room` | WebSocket のメッセージ、入退室・権限・共有状態、inLive SFU の操作 |

## ログインと権限

UniQUE の Discovery から認可、トークン、JWKS、UserInfo、失効の各エンドポイントを取得します。Authorization Code Flow で `openid profile` を要求し、PKCE S256、state、nonce、RS256 署名を検証します。公開クライアントで登録した場合は `UNIQUE_CLIENT_SECRET` を空欄にできます。ログアウト時はアプリのセッションと接続を終了し、UniQUE の `/revocation` でトークンを失効させます。UniQUE 側のブラウザーセッションは UniQUE のアカウント画面で管理できます。 [UniQUE の OIDC Discovery 実装](https://github.com/UniPro-tech/UniQUE/blob/cc59a00753c2842095680245ec82e92678558b6c/UniQUE-Auth/src/internal/router/metadata.go) · [UniQUE の失効処理](https://github.com/UniPro-tech/UniQUE/blob/cc59a00753c2842095680245ec82e92678558b6c/UniQUE-Auth/src/internal/router/revocation.go)

`ADMIN_SUBJECTS` に初期管理者の UniQUE `sub` をカンマ区切りで設定します。自分の `sub` はログイン後に同じブラウザーで `/api/me` を開くと `subject` フィールドで確認できます。設定の反映にはバックエンドを再起動します。

| 権限 | 操作 |
| --- | --- |
| 参加者 | 音声通話と画面の視聴 |
| 発表者 | 参加者の操作と画面共有 |
| 管理者 | 発表者の操作、参加者の権限変更、共有の強制終了 |

管理者はルームにいるユーザーの権限を変更でき、設定は退室後も保持されます。`ADMIN_SUBJECTS` で指定した初期管理者は環境変数で管理します。

## 通話と画面共有

異なるブラウザープロファイルでログインして両方から入室すると、参加者一覧と音声通話を確認できます。マイクは最初はオフで、選択した入力機器とオン・オフの設定は次回の入室に引き継がれます。参加者一覧には SFU の発言検知と、ブラウザーが取得した RTT と音声受信パケットロスを表示します。接続が切れた場合は自動で再入室します。再接続後に画面共有を続けるには、ブラウザーで共有対象を選び直します。

発表者か管理者が画面を選ぶと、サーバーが同時に1人の画面共有を受け付けます。取得条件の上限は 2560 × 1440、60 fps で、実際の解像度とフレームレートは共有対象、ブラウザー、回線に依存します。共有を終了しても音声通話は続きます。 [inLive SFU](https://github.com/inlivedev/sfu/tree/8c9d88bba2433a5bea8bb26b5c98cd33a01283d5) · [getDisplayMedia の取得条件](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia)

## ネットワーク

マイクと画面の取得には HTTPS またはブラウザーが安全なオリジンとして扱う `localhost` などが必要です。SFU は IPv4 と IPv6 の UDP ICE 候補を収集します。`ICE_SERVERS` はブラウザー用、`SFU_ICE_SERVERS` は SFU 用で、どちらも初期値は `[]` です。ネットワークをまたぐ場合は到達可能な STUN/TURN サーバーを設定してください。IPv6 リテラルは `[2001:db8::1]` のように角括弧で囲みます。ブラウザー用 TURN には通話参加者へ配布できる資格情報を使用してください。

```dotenv
ICE_SERVERS='[{"urls":["stun:stun.example.org:3478"]},{"urls":["turn:turn.example.org:3478?transport=udp"],"username":"live","credential":"password"}]'
```

### 本番配信

- SFU が使う UDP ポートをファイアウォールで許可します。ホストの動的ポート割り当て範囲を `49152–65535` に設定する構成では、UDP のこの範囲を開放します。 [Linux のポート割り当て](https://docs.kernel.org/networking/ip-sysctl.html#ip-local-port-range)
- サーバーが NAT の内側にある場合は、`SFU_ICE_SERVERS` に到達可能な STUN/TURN サーバーを設定します。
- `APP_ORIGIN` に公開 HTTPS URL を設定し、UniQUE に `${APP_ORIGIN}/api/auth/callback` を登録します。
- `pnpm build` の出力 `frontend/dist` と `/api` を同一オリジンで配信します。下の Caddy 設定では、ビルド出力を `/srv/lt-live/dist` に配置します。 [Caddy のリバースプロキシ](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy)

```caddyfile
live.example.jp {
    handle /api/* {
        reverse_proxy 127.0.0.1:8080
    }
    handle {
        root * /srv/lt-live/dist
        try_files {path} /index.html
        file_server
    }
}
```
