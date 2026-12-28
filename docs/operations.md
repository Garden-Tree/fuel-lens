# 運用ガイド

デプロイ構成、Supabase の自動停止対策、CI、初回セットアップ、トラブルシューティングをまとめます。
DB の SQL 手順（マイグレーション適用・RLS 監査・バックアップ）は [supabase/README.md](../supabase/README.md) にあります。

## 1. デプロイ構成

| 対象 | 構成 |
|---|---|
| ホスティング | Vercel（Hobby）。GitHub リポジトリ連携 |
| 本番（Production） | `main` ブランチ。ドメインは Vercel の **Settings → Domains** で管理 |
| プレビュー（Preview） | `develop` ブランチ（および PR）。Vercel が発行するプレビュー URL |
| DB | Supabase（Free プラン） |
| 認証 | Clerk |
| 定期実行 | Vercel Cron（本番デプロイのみ。keepalive と給油のお知らせの 2 本）+ GitHub Actions（[3 章](#3-supabase-の自動停止と-keepalive)、[4-10](#4-10-給油のお知らせweb-push)） |

- 環境変数は Vercel の **Settings → Environment Variables** で Production / Preview ごとに設定します（一覧は [setup.md](./setup.md#環境変数)）。
  変更は次回のデプロイから反映されます。
- Vercel Cron は本番デプロイでしか実行されないため、`CRON_SECRET` は Production に必須、Preview では任意です。
- **Clerk のインスタンス**: 本番は現在 Clerk の **開発インスタンス**（`pk_test_` / `sk_test_` キー）で動いています。
  開発インスタンスは本番運用を想定したものではないため、広く公開する前に本番インスタンスへ移行してください
  （作業内容は [roadmap.md](./roadmap.md) の「Clerk 本番インスタンスへの移行」）。

## 2. 初回セットアップチェックリスト

- [ ] **Supabase**: SQL Editor で `0001` → `0002` → `0003` を実行する（[supabase/README.md 1 章](../supabase/README.md#1-マイグレーションの適用)）
- [ ] **Supabase**: RLS とポリシーを監査する（[supabase/README.md 2 章](../supabase/README.md#2-rls-が有効か確認する)）
- [ ] **Clerk（開発インスタンス）**: JWT テンプレート `supabase` を作成し、環境変数 `NEXT_PUBLIC_CLERK_SUPABASE_JWT_TEMPLATE=supabase` を設定する（[supabase/README.md 3 章](../supabase/README.md#3-clerk-jwt-テンプレートの要件)）
- [ ] **Clerk（本番インスタンス）**: Supabase 連携を有効化し、Supabase に Third-Party Auth（Clerk）を追加する。`NEXT_PUBLIC_CLERK_SUPABASE_JWT_TEMPLATE` は **空のまま**にする（[auth-production.md](./auth-production.md)）
- [ ] **Vercel**: 環境変数を設定し、`CRON_SECRET`（任意で `SUPABASE_SERVICE_ROLE_KEY`）を Production に追加して再デプロイする（[3-3](#3-3-vercel-側の設定)）
- [ ] **Vercel**: **Settings → Cron Jobs** に `/api/keepalive`（`0 21 * * *`）が表示されることを確認する
- [ ] **給油のお知らせ（任意）**: `0006_push_subscriptions.sql` を適用し、VAPID の鍵と `SUPABASE_SERVICE_ROLE_KEY` を Production に設定する（[4-10](#4-10-給油のお知らせweb-push)）
- [ ] **GitHub**: リポジトリ Secrets に `SUPABASE_URL` / `SUPABASE_ANON_KEY` を追加し、ワークフローを手動実行する（[3-4](#3-4-github-側の設定)）
- [ ] **確認**: `curl` で `/api/keepalive` が 200 を返すことを確認する（[3-5](#3-5-動作確認)）

## 3. Supabase の自動停止と keepalive

### 3-1. 停止の仕組み

Supabase Free プランのプロジェクトは、**約 7 日間 DB へのアクセスが無いと一時停止（paused）** され、
API ゲートウェイが HTTP 540 を返すようになります（Free プランでは無効化できません）。
1 日に数回 DB にアクセスがあれば停止しないため、2 系統から定期的にハートビートを書き込みます。

停止中のアプリの動作（閲覧専用モード・バナー・再試行）は [architecture.md 6 章](./architecture.md#6-障害時の動作) を参照してください。

### 3-2. keepalive の構成

| 経路 | スケジュール | 仕組み |
|---|---|---|
| Vercel Cron（主） | `vercel.json` の `0 21 * * *`（UTC）= 毎日 06:00 JST 頃。Hobby は ±59 分のずれあり | `GET /api/keepalive`（`Authorization: Bearer <CRON_SECRET>`）→ RPC `keepalive_ping('vercel-cron')` と件数取得 |
| GitHub Actions（予備） | `.github/workflows/supabase-keepalive.yml` の `23 3,15 * * *`（UTC）= 12:23 / 00:23 JST 頃。手動実行も可 | PostgREST の `/rest/v1/rpc/keepalive_ping` を anon キーで直接 POST（一時的なネットワークエラーは 2 回までリトライ） |

- `keepalive_ping()` は `supabase/migrations/0002_keepalive.sql` で定義される `security definer` 関数で、
  `keepalive` テーブルの 1 行を更新して `last_ping` を返します。10 分以内の連続呼び出しは書き込みをスキップするため、
  公開情報である anon キーで連打されても負荷は増えません。`keepalive` テーブル自体には PostgREST から直接触れません。
- 公開リポジトリでは、60 日間リポジトリに動きが無いと GitHub Actions の schedule が自動で無効化されます。
  そのため Vercel Cron を主、GitHub Actions を予備としています。
- `/api/keepalive` は `CRON_SECRET` が未設定だと 500 を返し、誤って公開エンドポイントにならないようにしています。
  秘密の比較はタイミング攻撃対策付きです。

### 3-3. Vercel 側の設定

**Settings → Environment Variables** に以下を追加し、再デプロイします（Environment は Production 必須）。

| Name | Value | 備考 |
|---|---|---|
| `CRON_SECRET` | ランダムな長い文字列（`openssl rand -hex 32` など） | 設定すると Vercel が Cron 実行時に `Authorization: Bearer <CRON_SECRET>` を自動で付ける |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase の service_role キー | 任意。設定すると件数取得も成功する。**`NEXT_PUBLIC_` を付けない** |

`/api/keepalive` は `NEXT_PUBLIC_SUPABASE_URL` と、`SUPABASE_SERVICE_ROLE_KEY`（未設定なら `NEXT_PUBLIC_SUPABASE_ANON_KEY`）を使います。

### 3-4. GitHub 側の設定

**Settings → Secrets and variables → Actions → New repository secret** に以下を追加します。

| Name | Value |
|---|---|
| `SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `SUPABASE_ANON_KEY` | Supabase の anon（public）キー |

追加後、**Actions → "Supabase keepalive" → Run workflow** で手動実行し、成功することを確認します。
Actions タブに "This scheduled workflow is disabled" と表示されたら **Enable workflow** を押してください。

### 3-5. 動作確認

```bash
# 本番
curl -i -H "Authorization: Bearer <CRON_SECRET>" https://<your-domain>/api/keepalive

# ローカル（.env.local に CRON_SECRET を書いて npm run dev）
curl -i -H "Authorization: Bearer <CRON_SECRET>" http://localhost:3000/api/keepalive
```

| 結果 | 意味 |
|---|---|
| `200 {"ok":true,"paused":false,"last_ping":"...","key":"...","counts":{...},"elapsed_ms":...}` | 正常。10 分以内の再実行では `last_ping` は更新されない |
| `401 {"ok":false,"error":"Unauthorized"}` | ヘッダーの秘密が一致しない |
| `500 {"ok":false,"error":"CRON_SECRET is not configured"}` | `CRON_SECRET` が未設定 |
| `500 {"ok":false,"error":"Supabase env vars are not configured"}` | Supabase の URL / キーが未設定 |
| `503 {"ok":false,"paused":true,"status":540,...}` | プロジェクトが停止中（[3-6](#3-6-停止した場合の復旧)） |
| `503`（`paused: false`） | Supabase に接続できない、または 5xx |
| `502` | その他の RPC エラー（`0002_keepalive.sql` を適用していないなど） |

`key` は使ったキー（`service_role` / `anon`）です。anon キーで実行した場合、`counts` の各 `count` は `null`、
`error` は権限エラーになりますが、これは想定どおりです（keepalive 自体は成功しています）。

RPC を直接叩いて切り分けるには次のようにします。

```bash
curl -i -X POST "https://<project-ref>.supabase.co/rest/v1/rpc/keepalive_ping" \
  -H "apikey: <anon-key>" \
  -H "Authorization: Bearer <anon-key>" \
  -H "Content-Type: application/json" \
  -d '{"p_source":"manual"}'
# → 200 "2026-10-03T06:00:00.000000+00:00"
```

### 3-6. 停止した場合の復旧

症状:

- ログイン中の画面に「クラウドDBが一時停止中です。…」のバナーが出て、閲覧専用になる
- Supabase API が HTTP 540 を返す（`/api/keepalive` は `503 {"ok":false,"paused":true}`、
  GitHub Actions は「Supabase プロジェクトが一時停止 (paused) されています」の `::error::` 注釈で失敗する）
- Supabase Dashboard のプロジェクト一覧に "Paused" と表示される、または停止を知らせるメールが届く

復旧手順:

1. Supabase Dashboard → 該当プロジェクト → **Restore project** をクリックし、数分待つ（データは保持されます）
2. `curl` で `/api/keepalive` が 200 を返すことを確認する
3. アプリはバナーの「再試行」、またはネットワーク復帰・タブの再表示で自動的に通常モードに戻る
4. 両方の経路が止まっていた原因を確認する
   - Vercel: Deployments → 最新の本番デプロイ → Cron Jobs / Logs に `/api/keepalive` の実行があるか
   - GitHub: Actions タブで "Supabase keepalive" が無効化されていないか

停止したまま長期間（公式ドキュメント上は停止から 1 年。https://supabase.com/docs/guides/platform/free-project-pausing 参照）経つと Dashboard から復元できなくなるため、停止に気付いたら早めに Restore してください。

## 4. CI

`.github/workflows/ci.yml` が `main` / `develop` への push とすべての Pull Request で実行されます。

- Node 22、`npm ci` → `npm run lint` → `npx tsc --noEmit` → `npm test` → `npm run build`（タイムアウト 15 分）。
  ビルドは 3 回まで再試行する: `next/font/google` がビルド時に Google Fonts を取得するため、Actions のネットワークの一時的な失敗で「Can't resolve '@vercel/turbopack-next/internal/font/google/font'」になることがある（2026-10-14 に発生。同じコミットの再実行で成功）
- 同じブランチの古い実行は自動でキャンセルされます。権限は `contents: read` のみです。
- 全国平均のガソリン価格の自動 PR（`update-gas-price.yml`）は GITHUB_TOKEN で作るため、この CI は走りません。代わりにそのワークフロー内で lint / typecheck / test を実行し、結果を PR 本文に書きます（ビルドは実行しない）。ビルドまで確かめたいときは、そのブランチに人が空コミットを push すると CI が走ります（[4-8](#4-8-全国平均のガソリン価格の更新)）。
- ビルドはプレースホルダの環境変数で行い、Clerk / Supabase / Gemini の実 API には接続しません。
  Clerk の公開キーは形式チェックを通すため `pk_test_` + base64(`clerk.example.com$`) のダミー値を使っています。
  それでもビルドが失敗する場合は、Clerk 開発インスタンスの実キーをリポジトリ Secrets に登録して差し替えます。
- `next/font/google` がビルド時に Google Fonts を取得するため、ビルドにはインターネット接続が必要です。

## 4-2. Web Analytics（ページビュー計測）

`@vercel/analytics` の `<Analytics />`（`components/WebAnalytics.tsx` で包み、`app/layout.tsx` に 1 つ置いています）。Cookie は使わず、ページビューだけを Vercel に送ります（カスタムイベントは使いません。行動の計測は [4-6 の GA4](#4-6-google-analytics-4行動イベント)）。

- **有効化**: Vercel ダッシュボードの **Project → Analytics → Enable** を押す必要があります（押すまでデータは溜まりません）。有効化後、次のデプロイから `/_vercel/insights/*` が配信されます。
- **送信されるのは本番のみ**: パッケージは `NODE_ENV` で本番かどうかを判定し、開発・テストではコンソールに出すだけで送信しません。
- **除去する情報**: `beforeSend`（`lib/analytics/scrubUrl.ts`）でハッシュと、`utm_source` / `utm_medium` / `utm_campaign` / `utm_content` / `utm_term` 以外のクエリを落とします（共有トークン `?t=` や記録 ID は送らない）。集客の効果は Analytics の「UTM Parameters」で見られます。
  `?action=shared&t=<token>` の共有トークンや `/history#record-<id>` の記録 ID は送られません。
- **Hobby の上限**: 月 50,000 イベント（ページビュー + カスタムイベント、チーム内の全プロジェクト合計）、レポート期間 1 か月。カスタムイベントは Pro 以上です。
  上限を超えても課金されず、3 日の猶予後に収集が止まります（出典: https://vercel.com/docs/analytics/limits-and-pricing ）。
- CSP ヘッダーは設定していないため、追加の許可は不要です。`proxy.ts` の matcher は `_vercel` を除外しています。

## 4-3. Sentry（エラー監視）

`@sentry/nextjs`（11.7.0）で、ブラウザ・サーバーの未処理エラーを Sentry に集めます。**エラーだけ**を送り（`tracesSampleRate: 0`、Session Replay なし、個人情報の自動収集オフ。v11 では `sendDefaultPii` の代わりに `dataCollection` を使う）、無料枠の消費を抑えています。

| ファイル | 役割 |
|---|---|
| `instrumentation-client.ts` | ブラウザ側の初期化。SDK は動的 import で後から読み込み（DSN が無いビルドでは読み込まない）、読み込み前の未処理例外は控えて初期化後に送る |
| `lib/sentry/client.ts` / `lib/sentry/browserSdk.ts` | ブラウザでの遅延読み込み（`captureClientException` / `setClientSentryUser`）。クライアントのコードは `@sentry/nextjs` を静的に import しない（最初に読み込む JS から SDK を外すため） |
| `instrumentation.ts` / `sentry.server.config.ts` / `sentry.edge.config.ts` | サーバー側の初期化と `onRequestError`（Server Component・Route Handler・`proxy.ts` の例外） |
| `app/global-error.tsx` / `app/error.tsx` | レンダリングエラーを `captureClientException` で送る（日本語 UI はそのまま） |
| `lib/sentry/options.ts` / `lib/sentry/scrub.ts` | 共通オプションと、送信前に個人情報を落とす `beforeSend`（テストは `tests/sentryScrub.test.ts`） |
| `next.config.ts` | `withSentryConfig`（ソースマップのアップロード。環境変数だけで制御） |

- **DSN が未設定なら完全に無効**です（送信せず、コンソールにも何も出さない）。ローカル・CI・Preview は DSN を入れなければ従来どおりです。CI は Sentry 関連の環境変数なしでビルドできます。
- **環境名とリリース**: `VERCEL_ENV`（production / preview / development）と `VERCEL_GIT_COMMIT_SHA` を使います（`next.config.ts` がクライアントにも埋め込みます）。Vercel 以外では環境名は `NODE_ENV` になります。
- **送らない情報**: URL のクエリ文字列とハッシュ（共有トークン `?action=shared&t=…`、`#record-<id>`）、Cookie、`/api/analyze` のリクエスト本文（画像）とヘッダー、メールアドレス・IP・ユーザー名。ユーザーは Clerk の ID だけを紐づけます（`components/UserSync.tsx`）。
- **`/api/analyze` の相関**: 想定外の例外（`INTERNAL_ERROR`）は `requestId` タグ付きで送られます。画面に出るエラーの `requestId` で Sentry の Issue 検索（`requestId:xxxxxxxx`）や Vercel のログ（`[analyze xxxxxxxx]`）と突き合わせられます。

### 4-3-1. Sentry プロジェクトの作り方

1. https://sentry.io でアカウントを作り、**Create Project** → プラットフォームは **Next.js** を選ぶ。ウィザード（`npx @sentry/wizard`）は**実行しない**（設定済みのため）。
2. **DSN**: プロジェクトの **Settings → Client Keys (DSN)** にある `https://<key>@o<orgId>.ingest.sentry.io/<projectId>`。
3. **組織スラッグ / プロジェクトスラッグ**: **Settings → General Settings** に表示されるスラッグ（URL にも含まれる）。
4. **認証トークン**（ソースマップ用、任意）: **Settings → Developer Settings → Organization Tokens**（または **Auth Tokens**）で作成する。

### 4-3-2. Vercel の環境変数

**Settings → Environment Variables** に追加して再デプロイします。

| Name | Production | Preview | 備考 |
|---|---|---|---|
| `NEXT_PUBLIC_SENTRY_DSN` | **必須（これだけで有効化）** | 任意 | Preview にも入れると Preview のエラーも届く（Issue は `environment: preview` で分かれる） |
| `SENTRY_ORG` | 任意 | 任意 | ソースマップ用 |
| `SENTRY_PROJECT` | 任意 | 任意 | ソースマップ用 |
| `SENTRY_AUTH_TOKEN` | 任意 | 任意 | ソースマップ用。ビルド時のみ使う秘密なので `NEXT_PUBLIC_` を付けない。3 つ揃うとスタックトレースが元のソースで読める |

`NEXT_PUBLIC_` の値はビルド時にブラウザ向けバンドルへ埋め込まれるため、DSN を変えたら再デプロイが必要です。

### 4-3-3. 無料枠（Developer プラン）

月 5,000 エラー、ユーザー 1 人、データ保持 30 日、プロジェクト数は無制限（出典: https://sentry.io/pricing/ ）。同じ原因のエラーが大量に出ると枠を使い切るため、Issue が溜まっていないか時々確認してください。

### 4-3-4. 動作確認

1. DSN を入れてデプロイする（ローカルなら `.env.local` に `NEXT_PUBLIC_SENTRY_DSN` を入れて `npm run build && npm start`）。
2. エラーを起こす。対象のページを開き、ブラウザのコンソールで `setTimeout(() => { throw new Error("sentry test") })` を実行する（`setTimeout` の中で投げると未処理の例外として Sentry に送られる。2026-11-06 に本番で届くことを確認済み）。コードを変えずに確かめられるので、まずこの方法を使う。描画中のエラー（`app/error.tsx` の「問題が発生しました」画面）まで確かめたいときは、一時的に任意のコンポーネントの描画中に `throw new Error("sentry test")` を入れてもよい。
3. Sentry の **Issues** に `sentry test` が現れ、環境が `production`（ローカルは `production` ビルドなら `production`、`npm run dev` なら `development`）、URL にクエリやハッシュが付いていないことを確認する。コンポーネントにテスト用のコードを入れた場合は、確認後に必ず戻す。アプリ内ブラウザなどの開発者ツールのネットワーク欄には `ingest.sentry.io` への通信が表示されないことがあるため、届いたかどうかは Sentry の画面で確認する。
4. DSN が空のビルドでは、同じ操作をしても `ingest.sentry.io` への通信が発生しない。

広告ブロッカーがブラウザからの送信を止めることがあります（ブラウザ側のエラーが一部欠ける）。必要になったら `tunnelRoute` を検討しますが、`proxy.ts` の matcher からの除外とサーバーレス関数の実行増を伴うため、現状は使っていません。

## 4-4. OG 画像

- `app/opengraph-image.tsx` / `app/twitter-image.tsx`（`lib/og/renderOgImage.tsx`）は `dynamic = "force-dynamic"` で、**リクエスト時**に Google Fonts の CSS API から使う文字だけの Noto Sans JP / JetBrains Mono（700、ttf）を取得して描画します（ビルドは Google Fonts に依存しないので、取得失敗でビルドが壊れたり、フォント無しの画像が焼き込まれたりしません）。
- 公開ツールページにも専用の画像があります: `app/calc/`・`app/gas-cost/`・`app/warikan/`・`app/route-gas-cost/` などの `opengraph-image.tsx` / `twitter-image.tsx`（`lib/og/renderToolOgImage.tsx`）。ツール名・サブタイトル・計算式の例・「登録不要・無料」・ドメインを載せ、デザイントークンとフォント取得（`lib/og/shared.tsx`）はルートの画像と共通です。ページの `metadata.openGraph` に `images` を書かない限り、Next.js がこのファイルを `og:image` / `twitter:image` に自動で入れます（ルートの画像より優先）。画像のルートだけが動的で、`/calc` と `/gas-cost` のページ自体は静的なままです。新しい公開ページに専用画像を足すときは、同じ形で `renderToolOgImage` を呼ぶファイルを置きます。
- フォントの取得に失敗（5 秒でタイムアウト）した場合は console にエラーを出し、デフォルトフォントで描画します（日本語は表示されない）。クローラーのキャッシュに残らないよう、共有が崩れていたら Vercel のログで `OG 画像のフォント取得に失敗しました` を確認してください。

## 4-5. Google Play 版（TWA）

PWA を Trusted Web Activity として Google Play に出すための準備と手順は [play-store/README.md](./play-store/README.md)、掲載テキストとデータ セーフティの下書きは [play-store/listing.md](./play-store/listing.md) です。
運用で触るのは Vercel の環境変数 `ANDROID_ASSETLINKS_SHA256`（署名鍵の SHA-256。カンマ区切りで複数可）だけで、`/.well-known/assetlinks.json`（`app/.well-known/assetlinks.json/route.ts`）がそれを返します。
未設定のあいだは 404 です。値を変えたら再デプロイし、`curl -i https://fuel-lens.gadelog.com/.well-known/assetlinks.json` で 200 と JSON を確認します。
Play App Signing を使うので、アップロード鍵と Play のアプリ署名鍵の**両方**を入れます。`proxy.ts` の matcher は `/.well-known` を Clerk から除外しています（リダイレクトさせないため）。

## 4-6. Google Analytics 4（行動イベント）

Vercel Web Analytics（Hobby）はページビューしか取れないため、収益化の判断に使う「行動」を GA4 のイベントで計測します。
`components/GoogleAnalytics.tsx`（`app/layout.tsx` に 1 つ）が gtag.js を `next/script` の `afterInteractive` で読み込みます。

- **有効化は `NEXT_PUBLIC_GA_MEASUREMENT_ID`（`G-XXXX`）だけ**。未設定・形式違いのビルドでは gtag.js を一切読み込まず、イベントも何もしません（Sentry の DSN と同じ考え方）。ローカル・CI・Preview は入れなければ従来どおりです。値を変えたら再デプロイが必要です。
- **ページビュー**: 自動のページビューは切り（`send_page_view: false`）、App Router のパスが変わるたびに自前で `page_view` を送ります（`lib/analytics/ga.ts`）。`page_location` / `page_referrer` は Vercel Analytics と同じ `lib/analytics/scrubUrl.ts` でハッシュと `utm_*` 以外のクエリを落とします（`?action=shared&t=…`、`#record-<id>` は送らない）。
- **プライバシー**: `allow_google_signals: false`、`allow_ad_personalization_signals: false`。ユーザー ID・メール・記録の中身・金額・車名は送りません。イベントのパラメータは型（`lib/analytics/events.ts`）で列挙値・真偽値・数値に限り、送る直前にも英小文字の短い識別子以外の文字列を落とします（テストは `tests/analyticsEvents.test.ts`）。`source`・`medium`・`campaign` などは GA4 がセッションの流入元として読むので、パラメータ名に使いません（送る直前にも落とします。2026-12 までの `record_saved` は `source` で送っていたため、その期間の参照元には `scan`・`pair` などが混ざります）。外部送信の公表はプライバシーポリシーの 4-2 章です。
- CSP ヘッダーは設定していないため、`www.googletagmanager.com` / `*.google-analytics.com` の許可は不要です。

| イベント | パラメータ | 送る場所 |
|---|---|---|
| `cta_click` | `page`（公開ページのパス。区間ページ `/route-gas-cost/[slug]` は `/route-gas-cost` にまとめる）、`position`（`hero` / `bottom` / `header` / `cta_box` / `calc_result` / `calc_next` / `guide_top` / `excel_import` / `excel_template` / `route_inline` / `route_warikan`） | 公開ページの `/app` へのリンク（例外: `route_warikan` は区間ページから割り勘の計算機へのリンク、`excel_template` はテンプレートのダウンロード）に付けた `data-ga-cta` 属性を、`GoogleAnalytics.tsx` の 1 か所の click listener が拾う（公開ページは Server Component のまま） |
| `promo_impression` / `promo_click` | `promo_id`、`vehicle_type`（解析待ち）または `page`（公開ツールページ） | 解析待ちの PR を出したとき・リンクを押したとき（`lib/promo/useScanWaitPromo.ts`）、公開ツールページの PR（`components/ToolPagePromoCard.tsx`） |
| `scan_start` | `mode`（`single` / `pair` / `batch`）、`logged_in`、`trial` | 解析のリクエストを始めるとき（`lib/scan/useScanPipeline.ts` の `analyzeImage`、`lib/scan/useBatchScan.ts` の `start`） |
| `record_saved` | `record_source`（`scan` / `pair` / `batch` / `manual` / `calc` / `import` / `restore`）、`is_first`、`distance_mode`（`trip` / `odometer`。取り込み・復元は `mixed`） | 保存に成功したあとだけ（`lib/useRecordEditing.ts` の `addWithDuplicateCheck`、`lib/useRestoreRunner.ts`）。`is_first` は保存前の記録が 0 件か（前者は選択中の車両の一覧、後者は実行時に取り直した全記録） |
| `sign_up_prompt_click` | `prompt`（`trial_exhausted`） | お試しを使い切ったときの「ログインして続ける」（`TrialLoginPrompt`） |
| `a2hs_prompt` | `action`（`shown` / `install_click` / `dismissed` / `installed`） | ホーム画面に追加のカード（`AddToHomeScreenCard`、`lib/useAddToHomeScreen.ts`。`installed` は `appinstalled`） |
| `share_card` | `method`（`native` / `x` / `download`） | シェアカードの共有の成功・X の投稿画面を開いた・画像の保存（`components/share/ShareCardModal.tsx`） |
| `drive_cost_calculate` | `toll`（`yes` / `none` / `unknown`）、`picked_on_map` | `/drive-cost` で経路が出たとき（`app/drive-cost/_components/DriveCostCalculator.tsx`）。地名・座標・金額は送らない |
| `warikan_share` | `method`（`native` / `line` / `copy`） | `/warikan` の結果の「共有する」（Web Share API）・「LINE で送る」・「リンクをコピー」を押した（`app/warikan/_components/WarikanCalculator.tsx`）。入力は URL のクエリに載るが、`page_location` からは scrubUrl で落ちる |

### 4-6-1. GA4 側の設定

1. https://analytics.google.com で **管理 → 作成 → プロパティ**（タイムゾーン日本・通貨円）→ **データストリーム → ウェブ** に `https://fuel-lens.gadelog.com` を追加し、**測定 ID**（`G-` で始まる）を控える。拡張計測機能のうち「ページビュー」の「ブラウザの履歴イベントに基づくページの変更」は**オフ**にする（自前で送るため。二重計上を防ぐ）。
2. **管理 → データの収集と修正 → データ保持** で「イベントデータの保持」を **14 か月** にして保存する（既定は 2 か月）。
3. **管理 → データの収集と修正 → データ収集** で **Google シグナルのデータ収集を無効**のままにする（コード側でも `allow_google_signals: false`）。
4. 必要ならパラメータ（`record_source`・`position` など）を **管理 → カスタム定義** でイベント範囲のカスタムディメンションに登録する（登録しないとレポートの軸に出ない）。
5. Vercel の **Settings → Environment Variables** の Production に `NEXT_PUBLIC_GA_MEASUREMENT_ID` を入れて再デプロイする（Preview には入れない）。

### 4-6-2. 動作確認

- ブラウザの開発者ツールで `window.dataLayer` を見ると、`config`・`page_view`・各イベントが積まれている。Network に `www.googletagmanager.com/gtag/js` と `…google-analytics.com/g/collect` が出る。測定 ID が無いビルドではどちらも出ない。
- GA4 の **レポート → リアルタイム** で自分のアクセスとイベントを確認する。細かく見るときは [Google Analytics Debugger](https://chromewebstore.google.com/detail/google-analytics-debugger/jnkmfdileelhofjcijamephohjechhna) を有効にして **管理 → DebugView** を見る。`page_location` にクエリ（`utm_*` 以外）とハッシュが付いていないことも確認する。
- 広告ブロッカーは gtag.js を止めることがある（そのブラウザの計測が欠けるだけで、アプリの動作には影響しない）。

## 4-7. IndexNow（Bing・Yahoo! JAPAN への更新通知）

- 本番デプロイが成功すると、`.github/workflows/indexnow.yml` がサイトマップの全 URL を IndexNow に送る。Bing・Yahoo! JAPAN・Yandex などが受け取る。Google は IndexNow を使わない（Search Console で依頼する）。
- 合図は Vercel の GitHub 連携が作るデプロイの `deployment_status`（環境 `Production`・状態 `success`）。Preview では送らない。Secrets は不要。
- キーは `scripts/indexnow.mjs` の `INDEXNOW_KEY` と、同じ名前で置いた `public/<キー>.txt`。公開してよい値で、検索エンジンがサイトの所有確認に使う。変えるときは両方を同時に変える（テストが一致を確かめる）。
- 手動で送るときは Actions タブの IndexNow を workflow_dispatch で実行する。送る内容だけ見るなら `node scripts/indexnow.mjs --dry-run`。
- 成功は HTTP 200 か 202。403 はキーのファイルが読めない、422 は URL がキーのホストと合わないことを示す。

## 4-8. 全国平均のガソリン価格の更新

`/gas-cost` の一行回答・目安表・説明文、`/warikan`・`/annual-gas-cost`・`/route-gas-cost` の例の単価は `lib/nationalGasPrice.ts` の `NATIONAL_GAS_PRICE` から作ります。更新は自動化しています。

### 4-8-1. 自動更新の流れ（通常はマージするだけ）

1. 資源エネルギー庁が毎週水曜 14:00 ごろ（祝日などで木曜にずれる週がある。予定は[調査結果ページ](https://www.enecho.meti.go.jp/statistics/petroleum_and_lpgas/pl007/results.html)の「公表予定日」）に、その週の月曜の調査分を公表する。
2. `.github/workflows/update-gas-price.yml` が **水曜・木曜の 18:00 JST**（cron は UTC の `0 9 * * 3` / `0 9 * * 4`）に `node scripts/update-gas-price.mjs` を実行する。
   - 調査結果ページからリンクの文字に「結果詳細版」を含む xlsx（`/files/通し番号.xlsx`）を取り、1 枚目のシート（経済産業局別）の **全国（P 列、小数第 1 位）** のレギュラー・ハイオク・軽油を、各油種のブロックの最後の行（最新の調査日）から読む。
   - 公表日はシートの B2（ファイル名の `YYMMDD` と一致することを確かめる）。
   - 妥当性チェック: 3 油種がそろう・100〜300 円/L・3 油種の調査日が同じ・O 列（整数）と P 列が 1 円以内・調査日が現在の値より古くない・未来の日付でない。
   - 調査日が現在の値と同じなら何もしない（木曜の実行は水曜に取れていれば空振りする）。
3. 新しい調査日なら、ワークフローが `npm run lint` / `npm run typecheck` / `npm test` を実行し、ブランチ `chore/gas-price-<調査日>` で PR を作る。同じ調査日の PR（閉じたものを含む）があれば作らない。
   - GITHUB_TOKEN で作った PR では CI（`ci.yml`）が走らないので、PR 本文にワークフロー内のチェック結果と値の差分の表を書く。チェックが落ちたときは下書きの PR にしてジョブを失敗させる。
4. PR 本文の表と取得元を見て、問題がなければ **マージする**（本番デプロイで IndexNow にも通知される）。

テストは例の金額を `NATIONAL_GAS_PRICE` から計算するので、値が変わっても直す必要はありません（計算のロジックのテストは単価を固定しています）。

**前提**: リポジトリの Settings → Actions → General → Workflow permissions の「Allow GitHub Actions to create and approve pull requests」を有効にする。無効だと PR を作る手順で失敗する（ブランチは push 済みなので、ログに出る compare の URL から手で PR を作れる）。

### 4-8-2. 失敗したとき（手動の手順）

ワークフローが失敗すると GitHub から通知が来る。ログの先頭に原因（日本語）が出る。

| 症状 | 対処 |
|---|---|
| 「結果詳細版の xlsx へのリンクが見つかりません」「xlsx ではありません」「HTTP 4xx/5xx」 | 調査結果ページの構成変更か一時的な障害。時間をおいて Actions タブから workflow_dispatch で再実行する。続くならページを開いてリンクの形を確かめ、`findDetailXlsx` を直す |
| 「ブロックが見つかりません」「公表日（B2）が見つかりません」「食い違っています」「数値ではありません」 | xlsx の列・行の配置が変わった。xlsx を開いて全国の列と油種の並びを確かめ、`extractNationalPrices` とテストのフィクスチャを直す |
| 「範囲外です」「古いです」「未来の日付です」 | 公表値の誤りか読み違い。xlsx を開いて確かめる。正しい値なら手で更新する（下記） |
| チェック（lint / typecheck / test）が落ちて下書きの PR になった | 実行ログで落ちたテストを確かめ、その PR のブランチで直して下書きを解除する |

手で更新するとき:

1. 手元で `node scripts/update-gas-price.mjs --dry-run` を実行し、取得した値と差分を確かめる（ファイルは書き換えない）。取得できないときは調査結果ページの「結果詳細版（EXCEL形式）」を開き、最新の調査日の行で **全国** の列のレギュラー・ハイオク・軽油（消費税込み、円/L）を読む。
2. `--dry-run` を外して実行するか、`regular` / `highOctane` / `diesel` と `surveyDate`（調査日）・`publishedDate`（公表日）を手でまとめて書き換える（小数第 1 位まで。ハイオクが 181 円ちょうどでも `181.0` と書く。`キー: 値,` の形を変えない）。
3. `npm run lint && npm run typecheck && npm test` を通して PR を出し、マージする。

## 4-9. Upstash Redis（/api/analyze の回数制限）

`/api/analyze` の回数制限（1 分 5 回、お試しの IP ごとの 1 日 10 回）を、インスタンスのメモリではなく Upstash Redis で全インスタンス共通に数えます。
任意の設定で、未設定なら従来どおりメモリで数えます。仕様（キーの形・障害時の動き）は [api-analyze.md](./api-analyze.md#レートリミットの外部ストアupstash-redis)。

### 4-9-1. 設定手順（Vercel の Marketplace）

1. Vercel のプロジェクト → **Storage**（または **Integrations → Marketplace**）→ **Upstash**（Upstash for Redis）を選び、データベースを作る。
   - **Primary Region は Tokyo（`ap-northeast-1`）にする。** 関数は東京（`hnd1`）で動き、外部ストアの呼び出しは 300ms でタイムアウトするため、遠い地域だとメモリに切り替わりやすい。
   - プランは Free で足りる（1 リクエストあたり 1〜2 コマンド）。
2. 作ったデータベースをこのプロジェクトに接続する（環境は **Production**。Preview でも試すなら Preview も）。環境変数の接頭辞は既定の `KV` のままでよい。
3. プロジェクトの **Settings → Environment Variables** に `KV_REST_API_URL` と `KV_REST_API_TOKEN` が入ったことを確かめる
   （`KV_REST_API_READ_ONLY_TOKEN` / `KV_URL` / `REDIS_URL` も入るが使わない。読み取り専用のトークンでは数えられない）。
   接頭辞を `UPSTASH_REDIS_REST` にした場合や、Upstash のコンソールから手で入れる場合は `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` でもよい。
4. キーの HMAC の鍵があることを確かめる。`TRIAL_COOKIE_SECRET` が設定済みならそれを使う。分けたいときは `RATE_LIMIT_KEY_SECRET`（`openssl rand -base64 32`）を追加する。
   **どちらも無いと外部ストアは使われない**（生の IP を外部に置かないため）。
5. 再デプロイする（環境変数は関数の最初のリクエストで読む）。

### 4-9-2. 動作確認

- 本番で 1 回読み取りをしたあと、Upstash のコンソールの **Data Browser** に `fuel_lens:rl:minute:<ランダムな文字列>` のキーが TTL 付きで見えること（IP や `user_...` がそのまま入っていないこと）。
- Vercel の関数のログに `[rate-limit] 外部ストア（Upstash Redis）で回数を数えられませんでした` が出続けていないこと。
  出ている場合は括弧内の理由を見る: `HTTP 401` はトークンの誤り（読み取り専用トークンなど）、`タイムアウト` は地域が遠いか Upstash 側の障害。
  この間もメモリで数えるので `/api/analyze` は止まらない。

### 4-9-3. やめるとき

`KV_REST_API_*`（と `UPSTASH_REDIS_REST_*`）を消して再デプロイすれば、メモリだけで数える従来の動作に戻る。データベースのキーは TTL（最長 24 時間）で消える。

## 4-10. 給油のお知らせ（Web Push）

ログイン中の利用者が設定画面の「給油のお知らせ」をオンにした端末へ、前回の給油からいつもの間隔を過ぎた日に 1 回だけ通知を送ります
（判定の規則と構成は [architecture.md「給油のお知らせ」](./architecture.md#給油のお知らせweb-push)）。

| 項目 | 内容 |
|---|---|
| Cron | `vercel.json` の `/api/push/reminders`、`0 9 * * *`（UTC）= 毎日 18:00 JST 頃（Hobby は ±59 分のずれあり）。keepalive とは別の Cron（Hobby の上限は 1 プロジェクト 100 本・1 日 1 回まで。2026-11 時点の [Vercel のドキュメント](https://vercel.com/docs/cron-jobs/usage-and-pricing)） |
| 認証 | keepalive と同じ `Authorization: Bearer <CRON_SECRET>`。`CRON_SECRET` 未設定は 500、不一致は 401 |
| 必要な環境変数 | `NEXT_PUBLIC_VAPID_PUBLIC_KEY`・`VAPID_PRIVATE_KEY`・`VAPID_SUBJECT`・`SUPABASE_SERVICE_ROLE_KEY`（Production）。どれかが無いと送らずに `200 {"ok":true,"skipped":"..."}` を返す |
| DB | `supabase/migrations/0006_push_subscriptions.sql`（`push_subscriptions` テーブル）。**`NEXT_PUBLIC_VAPID_PUBLIC_KEY` を設定する前に適用する** |
| 読む列 | `push_subscriptions` の送信に使う列（`enabled = true` の行）と、利用者ごとの直近 11 件の `fuel_records.id` / `date` だけ |

### 4-10-1. 有効にする手順

1. Supabase の SQL Editor で `supabase/migrations/0006_push_subscriptions.sql` を実行し、[supabase/README.md 2 章](../supabase/README.md#2-rls-が有効か確認する)の監査で `push_subscriptions` のポリシーが 3 本だけであることを確かめる。
2. 手元で VAPID の鍵の組を作る（一度だけ。リポジトリには書かない）。

   ```bash
   npx web-push generate-vapid-keys
   # =======================================
   # Public Key:
   # BKx...（87 文字ほど）
   # Private Key:
   # 3fQ...（43 文字ほど）
   # =======================================
   ```

3. Vercel の **Settings → Environment Variables**（Production）に次を追加し、再デプロイする（公開鍵はビルド時に埋め込まれる）。

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | 手順 2 の Public Key |
   | `VAPID_PRIVATE_KEY` | 手順 2 の Private Key（**`NEXT_PUBLIC_` を付けない**） |
   | `VAPID_SUBJECT` | `mailto:<連絡先のメールアドレス>` |
   | `SUPABASE_SERVICE_ROLE_KEY` | 未設定なら Supabase の service_role キー |

4. **Settings → Cron Jobs** に `/api/push/reminders`（`0 9 * * *`）が出ることを確かめる。
5. 設定画面でオンにし（iPhone はホーム画面に追加したアプリから）、次の手順で動作を確かめる。

鍵を作り直すと、既存の購読には届かなくなります（プッシュサービスが 403 などを返す）。作り直したときは利用者にオンにし直してもらう必要があるため、鍵は変えないでください。

### 4-10-2. 動作確認

```bash
curl -i -H "Authorization: Bearer <CRON_SECRET>" https://<your-domain>/api/push/reminders
```

| 結果 | 意味 |
|---|---|
| `200 {"ok":true,"subscriptions":N,"users":N,"sent":N,"skipped":N,"deactivated":N,"failed":N,...}` | 正常。`skipped` は「まだ間隔を過ぎていない・同じ記録に送り済み」など。`deactivated` は 404 / 410 で無効にした購読 |
| `200 {"ok":true,"skipped":"vapid_not_configured"}` | VAPID の 3 つのどれかが無い（`VAPID_SUBJECT` が `mailto:` / `https://` で始まらない場合も） |
| `200 {"ok":true,"skipped":"service_role_not_configured"}` | `SUPABASE_SERVICE_ROLE_KEY` が無い |
| `401` / `500 CRON_SECRET is not configured` | keepalive と同じ |
| `503`（`paused: true` なら Supabase の停止） / `502` | 購読を読めない（`0006` の未適用など）。Vercel の Logs の `[push]` を見る |

同じ記録には 2 回送らず、最後に送ってから 20 時間以内も送らないため、手で何度呼んでも重複して届きません。
すぐに試したいときは、SQL Editor で自分の購読の `last_notified_record_id` / `last_notified_at` を null に戻し、最後の記録が 14 日以上前の状態で呼びます。

`failed` が増えたときは Vercel の Logs の `[push]` を見ます（値は出さず、種類だけを出す）。

| ログ | 意味と対処 |
|---|---|
| `VAPID の設定に問題があります: key-pair-mismatch` | 秘密鍵と公開鍵が別の組。`npx web-push generate-vapid-keys` の同じ出力の 2 つを設定し直して再デプロイし、端末側でお知らせをオフ → オンにして購読し直す |
| `… invalid-private-key` / `subject-localhost` / `subject-whitespace` | 秘密鍵の貼り間違い、`VAPID_SUBJECT` が localhost を指している、空白が混じっている |
| `送信に失敗: <購読 id> 403 BadJwtToken` | Apple が VAPID の署名を受け付けない。多くは `VAPID_SUBJECT` の形式（`mailto:you@example.com` か `https://<本番ドメイン>` にする） |
| `送信に失敗: <購読 id> 403 VapidPkHashMismatch` | 購読したときの公開鍵と、今の鍵が違う（鍵を作り直した）。端末でオフ → オンにして購読し直す |

## 4-11. Google Maps Platform（/drive-cost）

`/drive-cost`（地図で 2 地点を選んで高速代とガソリン代を出すページ）は、`GOOGLE_MAPS_SERVER_KEY` と `GOOGLE_MAPS_BROWSER_KEY` の両方があるビルドでだけ公開される。無ければページと API は 404 で、ナビ・サイトマップ・区間ページからのリンクも出ない。

### 4-11-1. 有効にする手順

1. [Google Cloud コンソール](https://console.cloud.google.com/) でプロジェクトを作り、**お支払い** に請求先アカウントを結び付ける。
2. **API とサービス → ライブラリ** で Maps JavaScript API・Routes API・Places API (New)・Geocoding API を有効にする。
3. **Google Maps Platform → 割り当て** で、1 日の上限を次の値まで下げる（**必ず行う**。アプリ側の上限は Upstash が落ちるとインスタンスごとの数え方になる）。

   | API | 使うところ | 1 日の上限 | 無料枠（月） |
   |---|---|---|---|
   | Routes API（ComputeRoutes） | 距離と高速代。出発日時を指定するので Pro | 150 | 5,000 |
   | Places API (New)（Autocomplete） | 地名の候補 | 300 | 10,000 |
   | Places API (New)（Place Details） | 候補の座標 | 300 | 10,000 |
   | Geocoding API | 地図で選んだ地点の地名 | 300 | 10,000 |
   | Maps JavaScript API（地図の読み込み） | 地図の表示 | 300 | 10,000 |

4. **お支払い → 予算とアラート** で少額（例: 100 円）の予算を作り、メールで知らせるようにする（予算は通知だけで、課金は止めない。止めるのは 3 の割り当て）。
5. **認証情報** で鍵を 2 つ作る。
   - サーバー用: API の制限で Routes API・Places API (New)・Geocoding API だけにする（Vercel は送信元の IP が決まらないので IP の制限は付けられない）。
   - 地図の表示用: アプリケーションの制限で「ウェブサイト」に `https://fuel-lens.gadelog.com/*`、API の制限で Maps JavaScript API だけにする。
6. Vercel の **Settings → Environment Variables** の Production に `GOOGLE_MAPS_SERVER_KEY` と `GOOGLE_MAPS_BROWSER_KEY` を入れて再デプロイする。

アプリ側の上限は `lib/server/driveCost/limits.ts`（サイト全体で経路 1 日 150 回・ほかは 300 回、IP ごとに 1 分 40 回・経路 1 日 20 回）。上げるときは無料枠と 3 の割り当ても見直す。料金と無料枠は[公式の価格表](https://developers.google.com/maps/billing-and-pricing/pricing)で確かめる。

### 4-11-2. 確認とやめるとき

- `/drive-cost` で地図が出て、東京駅〜名古屋駅などの合計が出ることを確かめる。地図だけ出ないときは、表示用の鍵のリファラーと API の制限を見る。
- 2027-02-04 に NEXCO の料金が変わる（深夜割引の見直しなど）。2026-12-23 の時点で Google の料金は変更前のまま。Google が新しい料金を返すようになったら、`lib/driveCost.ts` の `NEW_TOLL_FROM` と画面の注意書きを消す。
- やめるときは 2 つの環境変数を消して再デプロイする。

## 5. トラブルシューティング

| 症状 | 原因と対処 |
|---|---|
| ログイン中なのに `permission denied for table users` / `vehicles` / `fuel_records`、または画面に「アクセス権限がありません。ログインし直してください。」 | JWT の `role` が `authenticated` でない、または署名鍵が Supabase の JWT Secret と一致せず anon として実行されている。Clerk の JWT テンプレート `supabase` を確認する（[supabase/README.md 3 章](../supabase/README.md#3-clerk-jwt-テンプレートの要件)） |
| 「認証トークンを取得できませんでした。再ログインしてください。」 | Clerk からトークンを取得できない。Clerk Dashboard に JWT テンプレート `supabase` が存在するか（`NEXT_PUBLIC_CLERK_SUPABASE_JWT_TEMPLATE` を設定したインスタンスのみ）、本番インスタンスでは Supabase 連携 / Third-Party Auth が有効か、セッションが有効かを確認する |
| 他のユーザーの行まで見える | 手作業で作った余分なポリシーが残っている。ポリシーを監査して削除する（[supabase/README.md 2 章](../supabase/README.md#2-rls-が有効か確認する)） |
| 「クラウドDBが一時停止中です。…」のバナー、API が 540 | プロジェクトが停止している（[3-6](#3-6-停止した場合の復旧)） |
| 「クラウドDBに接続できません。…」のバナー | ネットワーク断、または Supabase が 5xx を返している。復旧後に「再試行」を押す |
| `/api/keepalive` が 401 / 500 | `CRON_SECRET` の不一致 / 未設定（[3-5](#3-5-動作確認)） |
| 設定画面に「給油のお知らせ」が出ない | 未ログイン、または `NEXT_PUBLIC_VAPID_PUBLIC_KEY` が未設定（設定後は再デプロイが必要）（[4-10](#4-10-給油のお知らせweb-push)） |
| 「お知らせの設定を保存できませんでした。…」 | `0006_push_subscriptions.sql` が未適用、または障害中。ブラウザの console に Supabase のエラーが出る |
| お知らせが届かない | `/api/push/reminders` を `curl` で呼んで `skipped` / `failed` を見る（[4-10-2](#4-10-2-動作確認)）。iPhone はホーム画面のアプリでオンにしたか、端末の設定で通知が許可されているかを確かめる |
| iPhone のホーム画面のアプリで、ステータスバーの下がぼけた帯になる | ステータスバーが `black-translucent` のまま。いまは `black`（不透明）なので、古い設定で追加したアイコンを削除してホーム画面に追加し直す（[architecture.md 9 章](./architecture.md#9-pwa)） |
| デプロイ後も画面が古いまま・静的ファイルのキャッシュを捨てたい | SW は `/_next/static/`（ハッシュ付きのファイル名）だけをキャッシュするので、新しいデプロイは HTML から新しいファイル名を読む。キャッシュ自体を捨てたいときは `public/sw.js` の `STATIC_CACHE` の版を上げてデプロイする（次の起動の `activate` で古い版を消す）（[architecture.md 9 章](./architecture.md#9-pwa)） |
| AI 解析が 403 `ORIGIN_MISMATCH` | リバースプロキシやカスタムドメインで `Host` が公開ホストと異なる。`NEXT_PUBLIC_APP_URL` を設定する（[api-analyze.md](./api-analyze.md)） |
| AI 解析が 500 `SERVER_MISCONFIGURED` | `GEMINI_API_KEY` が未設定 |
| ローカルの記録がクラウドに移行されない | 画面の移行エラー表示を確認する。データはブラウザに残り、次回の読み込みで再試行される（[architecture.md 5 章](./architecture.md#5-ローカル--クラウド移行)） |

## 週次の利用状況（集客の効果測定）

[supabase/runbooks/weekly_metrics.sql](../supabase/runbooks/weekly_metrics.sql) を Supabase の SQL Editor で実行する（読み取りのみ・件数だけ）。

**先にオーナー自身の user_id を設定する。** プレビュー（開発用 Clerk インスタンス）でログインしても、書き込み先は本番と同じ Supabase DB なので、
オーナーの本番ログインとテストアカウントの記録が数字に混ざる。SQL 冒頭の `internal_users`（一時テーブル）に除外したい `user_id` を書く:

1. ファイル内の「0b」のコメントを外して単独で実行し、最初の記録が古い / 記録数が多い `user_id` から自分のものを選ぶ（メールアドレスは出ない）。プレビューのテストアカウントも同様に探す。
2. 「0」の `array[...]` の `'<オーナーの user_id（…）>'` 2 行を実際の id に置き換える（アカウントが 1 つなら 1 行を消す）。**実際の id はコミットしない**（実行したら戻す）。
3. 「0」の 2 文（drop / create temp table）と実行したいクエリを一緒に選んで実行する。SQL Editor は最後の文の結果しか出さず、一時テーブルは接続ごとに消えるため。

placeholder のままでもクエリは動く（誰も除外されず全ユーザーを数える）。

- 全体の件数（ユーザー・車両・記録）
- 直近 12 週の新規ユーザー・記録したユーザー・追加された記録
- 定着（記録が 2 回以上・5 回以上のユーザーの割合）
- 記録の入口（`fuel_records.source`）: 直近 12 週 × 入口ごとの記録数と、最初の記録の入口ごとのユーザー数（クエリ 4a / 4b）。
  入口は `scan`（撮影・アルバム）/ `manual`（手動入力）/ `calc`（燃費計算ページから引き継いだ手動入力）/ `import`（Fuelio・CSV の取り込み）/
  `restore`（バックアップの復元）/ `unknown`（`0005` より前の記録）。どの入口から記録が生まれているか（＝どの集客の入口が効いているか）を見る。
  取り込み・復元の記録は `created_at` が元の記録の日時のままなので、取り込んだ週ではなく記録した週に入る。
  `source` は画面に出さず、計算にも使わない。値は `lib/types.ts` の `RecordSource`（今後 `batch` / `pair` / `trial` などが増えることがある）。
  **`0005_record_source.sql` はこのリリースのデプロイ前に適用する**（未適用だと記録の保存が `PGRST204` で失敗する。[supabase/README.md](../supabase/README.md)）

流入元は Vercel Web Analytics の Referrers、検索語は Search Console（`https://fuel-lens.gadelog.com/`。所有権確認ファイル `public/google9896bbc9767c6e06.html` は消さない）で見る。
Bing は Bing Webmaster Tools（オーナーの Google アカウント。2026-10-15 に Search Console から取り込み、サイトマップも取り込み済み）で見る。所有権は Search Console 経由で確認しているため、上の確認ファイルが Bing 側の確認も兼ねる。

公開ページを増やしたら、Search Console の「URL 検査」→「インデックス登録をリクエスト」と、Bing Webmaster Tools の「URL Submission」で新しい URL を送る（サイトマップだけでも拾われるが、数日〜数週間早くなる）。
2026-10-15 時点: トップは 2026-05-10 のクロール（当時は `X-Robots-Tag: noindex`）のまま除外されていたため再クロールを依頼済み。`/calc` は「検出 - インデックス未登録」で依頼済み。
集客用の下書きはリポジトリ直下の `marketing/`（`.gitignore` 済み。個人の燃費データを含むため公開リポジトリにコミットしない）。
