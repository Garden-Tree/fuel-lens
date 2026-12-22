# アーキテクチャ

FuelLens の構成、データの流れ、主要なモジュールの役割をまとめます。
デプロイ・運用は [operations.md](./operations.md)、AI 解析 API は [api-analyze.md](./api-analyze.md) を参照してください。

## 1. ディレクトリ構成

| パス | 役割 |
|---|---|
| `app/page.tsx` | ランディングページ（Server Component）。検索向けのタイトル・説明（`title.absolute`。レイアウトのタイトルのテンプレートは使わない）と構造化データ（`WebApplication`）は `lib/landingPage.ts`。対話部分は `components/landing/*`。右上のログインボタン（`HeaderAuthButtons`）はページの読み込み完了後に `ClerkHeaderAuth`（`ClerkProvider` + `SignedIn` / `SignedOut` / `SignInButton`）を動的に読み込む（clerk-js を初期表示に載せないため。読み込むまではボタンを出さない） |
| `app/(app)/app/page.tsx`、`app/(app)/app/_components/` | ホーム画面（`/app`）。燃費メーターのヒーロー、今月の集計、最近の記録、記録の入口（撮影 / アルバム / 2 枚で撮る / 手動）。スキャン（画像の選択・ドロップ・貼り付け）と手動入力・最新記録の編集もここ。ページはフックと部品を組み合わせるだけで、部品は `_components/`（`EfficiencyGauge` / `LatestRecordCard` / `MonthSummarySection` / `RecentRecordsSection` / `ScanEntryList` / `WelcomeCard` / `DropZoneRow` / `ManualEntryCard` / `ScanPanel` / `ScanReadyPrompt` / `TwoPhotoScanSheet` / `RecordCardSkeleton` / `ShortcutActionHandler`）に分割。表示用の純粋関数は `lib/home/`（[メイン画面の構成](#メイン画面の構成app)） |
| `app/(app)/history/page.tsx`、`app/(app)/history/_components/` | 履歴一覧。年・月・並び順のチップ（`HistoryToolbar`）と CSV 出力、月ごとの見出し付きの一覧（`RecordRow`）、行を開いて明細・編集・別車両への移動・削除（`RecordDetail`）。`/history#record-<id>` でその記録を開く。絞り込み・月ごとのまとめは純粋関数 `lib/history/`（[履歴画面の構成](#履歴画面の構成history)） |
| `app/(app)/stats/page.tsx`、`app/(app)/stats/_components/` | 統計の平均燃費ヒーロー（推移グラフ付き）・費用・月ごとの給油代・単価の推移（recharts）。ページは車両・期間の状態と `buildStatsModel` の結果を部品に渡すだけで、部品は `_components/` に分割（recharts 用の色は `chartTheme.ts`）。期間フィルタ（3 ヶ月 / 6 ヶ月 / 1 年 / 全期間）。スタンド比較の部品は残してあるが画面には出さない（[11 章](#11-統計)） |
| `app/(app)/settings/page.tsx` | 設定画面（`/settings`）。見出し付きのグループリストで、データ概要・バックアップ・復元・インポート（[8 章](#8-バックアップと復元)）・アカウント（[アカウント削除](#アカウント削除)） |
| `app/privacy/page.tsx`、`app/terms/page.tsx`、`components/LegalPage.tsx` | プライバシーポリシー（`/privacy`）と利用規約（`/terms`）。ログイン不要の静的ページ（Google OAuth 同意画面用）で、共通レイアウトは `LegalPage`（タブバーなし）。ランディングのフッターと設定画面の「このアプリについて」からリンク |
| `app/manifest.ts` | PWA の Web App Manifest（`/manifest.webmanifest`。[9 章](#9-pwa)） |
| `app/robots.ts`、`app/sitemap.ts`、`lib/siteUrl.ts` | `/robots.txt`（`/api/`・`/settings`・`/history`・`/stats` を除外）と `/sitemap.xml`（`/`・`/calc`・`/gas-cost`・`/warikan`・`/route-gas-cost` と区間ごとのページ・`/annual-gas-cost`・`/fuel-convert`・`/expense`・`/app`・`/privacy`・`/terms`）。サイト URL は `getSiteUrl()`（`NEXT_PUBLIC_APP_URL`、無効・未設定なら `https://fuel-lens.gadelog.com`） |
| `app/opengraph-image.tsx`、`app/twitter-image.tsx`、`lib/og/renderOgImage.tsx` | SNS 共有用の 1200×630 画像（`next/og` の `ImageResponse`）。2 つの route は同じ `renderOgImage()` を呼ぶだけ。Noto Sans JP / JetBrains Mono をリクエスト時に Google Fonts から取得（[operations.md](./operations.md#4-4-og-画像)）。`app/layout.tsx` の `twitter.card` は `summary_large_image` |
| `app/api/analyze/route.ts` | Gemini で画像（1 枚、またはレシートとメーターの 2 枚）を解析する API（[api-analyze.md](./api-analyze.md)。本体は `lib/server/analyze/`、プロンプトは `prompt.ts`） |
| `app/api/account/route.ts`、`lib/server/account/handler.ts` | アカウント削除の API（`DELETE /api/account`。Clerk のユーザーを削除する。[api-account.md](./api-account.md)） |
| `app/api/keepalive/route.ts` | Supabase 自動停止対策のエンドポイント（[operations.md](./operations.md#3-supabase-の自動停止と-keepalive)） |
| `app/api/push/reminders/route.ts`、`lib/server/push/reminderHandler.ts` | 給油のお知らせ（Web Push）を送る Cron のエンドポイント（`GET`、`CRON_SECRET`）と送信の本体（[給油のお知らせ](#給油のお知らせweb-push)） |
| `lib/push/` | 給油のお知らせの判定（`reminder.ts`。純粋関数）、環境の判定と鍵の変換（`support.ts`）、VAPID の設定（`config.ts`）、ブラウザ側の購読・保存（`browser.ts`） |
| `app/layout.tsx` | ルートレイアウト。フォント（数字用の JetBrains Mono。日本語は端末のフォント）、`ServiceWorkerRegister` / `WebAnalytics` / `GoogleAnalytics`（`NEXT_PUBLIC_GA_MEASUREMENT_ID` があるときだけ GA4。[operations.md](./operations.md#4-6-google-analytics-4行動イベント)）、`metadata` と `viewport`、`IosViewportGuard`（iOS だけ viewport に `maximum-scale=1` を足して入力欄の自動ズームを止める。ピンチズームは有効のまま。判定は `lib/iosViewport.ts`）。Clerk・トースト・Supabase は載せない（公開ページ `/`・`/calc`・`/gas-cost`・`/privacy`・`/terms` を軽くするため） |
| `app/(app)/layout.tsx` | アプリ画面（`/app`・`/history`・`/stats`・`/settings`。ルートグループなので URL は変わらない）の共通レイアウト。`ClerkProvider`（`localization` は `lib/clerkLocalization.ts`） / `InitialAuthProvider`（サーバーの `auth()` の結果。[2 章「最初の描画」](#2-データフロー)。このため 4 画面は動的描画） / `ToastProvider` / `UserSync` / `SupabaseStatusBanner`、Clerk Frontend API への `preconnect`（`lib/clerkFrontendApi.ts`）。画面の枠 `AppShell` もここで描画する。各画面に `loading.tsx`（見出しとスケルトン。[画面の切り替え](#画面の切り替えタブのタップ)） |
| `app/globals.css` | デザイントークン（`@theme`）と `num` などのユーティリティ（[design-system.md](./design-system.md)） |
| `components/AppShell.tsx` / `components/AppNav.tsx` / `components/ScanActionMenu.tsx` / `components/ScanActions.tsx` | アプリ画面の枠。`AppShell`（本文の器とナビ。`app/(app)/layout.tsx` が描画し、画面の切り替えでは作り直さない）/ `AppPage`（各ページの最上位。本文の幅）/ `PageHeader`（見出し + 車両チップ）/ `HookErrorLine` / `ReadOnlyCaption`、ナビ（スマホは下部タブバー、PC は左サイドバー）、スキャンメニュー（撮影する / アルバムから選ぶ / レシートとメーターを別々に撮る / 手動で入力）と、ホームがメニューに処理を登録する `ScanActionsProvider` / `RegisterScanActions`（[ナビゲーションとスキャンメニュー](#ナビゲーションとスキャンメニュー)） |
| `components/ui/*` | デザインシステムの部品（`Section` / `GroupedList` / `ListRow` / `ValueRow` / `SegmentedControl` / `Chip` / `IconButton` / `Num` / `Menu` / `MenuItem` / `BrandMark`）。`@/components/ui` から import する |
| `app/error.tsx` / `app/global-error.tsx` / `app/not-found.tsx` | エラー画面・404 |
| `components/ScanReviewSheet.tsx` | スキャン結果の確認シート（保存前に確認・修正する） |
| `components/EditFuelRecordForm.tsx` | 記録の入力フォーム（手動入力・編集・確認シートで共用） |
| `components/RecordBadges.tsx` | 部分給油・記録漏れ・燃料種別のバッジ（履歴の行で使用） |
| `components/ManageVehiclesModal.tsx` / `components/VehicleSelector.tsx` | 車両の管理モーダル / 車両の切り替え（ヘッダー右の「<車両名> ▾」チップ → メニュー。最後の項目「車両を管理」でモーダルを開く） |
| `components/Modal.tsx` | 共通モーダル。`useFocusTrap` + `useBackdropClose` + Escape + 任意の本文スクロールロックを束ね、`role="dialog"` / `aria-modal` / `aria-labelledby` を付ける。保存中は `disableClose` で Escape・背景クリック・× を無視。`Modal.Header`（見出しと ×）/ `Modal.Body` / `Modal.Footer`、Escape だけ別処理にする `onEscape` |
| `components/vehicles/*` / `lib/useVehicleDraft.ts` | 車両の管理モーダルの部品。`VehicleRow`（表示 / 編集行、削除確認文 `deleteConfirmMessage`）、`AddVehicleForm`、`VehicleSettingsFields`（距離の入力方式・既定の燃料種別・車両タイプの切り替え、`modeSwitchNote`）。追加フォーム・編集行の下書きと検証は `useVehicleDraft` |
| `components/BackupPanel.tsx` | 設定画面の本体。データ概要、JSON / CSV の書き出し、復元（ファイル選択 → 件数プレビュー → 確認 → 追加） |
| `components/PushReminderPanel.tsx` | 設定画面の「給油のお知らせ」のスイッチ（ログイン中かつ `NEXT_PUBLIC_VAPID_PUBLIC_KEY` があるときだけ。状態と切り替えは `lib/push/usePushReminder.ts`。[給油のお知らせ](#給油のお知らせweb-push)） |
| `components/ImportNextStepCard.tsx` | 取り込み完了後のカード。次の給油からの撮り方に加え、使える端末では「給油のお知らせをオンにする」（`pushOfferOf`）と「ホーム画面に追加」（`useAddToHomeScreen`）を案内する |
| `components/AccountPanel.tsx` / `components/landing/AccountDeletedNotice.tsx` | 設定画面の「アカウント」（ログイン中はアカウント削除、未ログインはこの端末のデータの削除）/ 削除後にランディング（`/?deleted=1`）で一度だけ出す通知（[アカウント削除](#アカウント削除)） |
| `components/ImportPanel.tsx` / `components/GenericCsvMappingForm.tsx` | 設定画面の「インポート」。Fuelio / FuelLens の CSV を読み込み、それ以外の CSV は列の割り当て（`GenericCsvMappingForm`）を選ばせて、復元と同じ流れで追加する（[8 章](#インポートcsv)） |
| `components/RestoreCounts.tsx` / `components/settingsUi.ts` | 復元・取り込みの件数プレビュー（と補足の箇条書き） / 設定画面のパネルで共有するクラス名と処理中フラグの型（`SettingsBusy`） |
| `components/Toast.tsx` | `ToastProvider` と `useToast()`（通知と確認ダイアログ） |
| `components/share/*` / `lib/share/` | 「今月の燃費をシェア」。`ShareCardButton`（ボタン。燃費が無ければ描画しない）と `ShareCardModal`（プレビューと 共有する / X に投稿 / 画像を保存）、モデル `lib/share/card.ts`（`shareCardModelOf`・文言・URL）と canvas の描画 `lib/share/drawCard.ts`（[シェアカード](#シェアカード今月の燃費をシェア)） |
| `components/UserSync.tsx` | ログイン中のユーザーを `users` テーブルへ upsert |
| `components/SupabaseStatusBanner.tsx` | クラウド障害時の警告バナーと「再試行」 |
| `lib/types.ts` | ドメインの型と定数（`FuelRecord` / `Vehicle` / `VehicleSettings` / `VehicleType` / `FuelType` / `FUEL_TYPES` / `FUEL_TYPE_LABELS` / `DistanceMode` / `RecordInput` / `NewRecordField`）。import なし。フックのファイル（`useFuelRecords` / `useVehicles` / `useRecordForm`）は互換のため再エクスポートしている（`@deprecated`） |
| `lib/dates.ts` | 日付・日時の検証と変換（`isValidCalendarDate` / `normalizeDateString` / `parseLocalDate` / `localDateString` / `todayLocalISO` / `subtractMonthsClamped` / `normalizeTimestamp`）。import なしの純粋関数 |
| `lib/events.ts` | アプリ内の window イベント。`FUEL_RECORDS_CHANGED_EVENT` と `notifyRecordsChanged()`、購読フック `useWindowEvent(name, handler)` |
| `lib/useReturnRefresh.ts` | 画面に戻ったときの再取得のフック `useReturnRefresh(callback, { enabled })` と判定の純粋関数 `shouldRefreshOnReturn`（[4 章](#画面に戻ったときの再取得両フック共通libusereturnrefreshts)） |
| `lib/vehicleSelection.ts` | 選択中の車両の決定（`pickSelected` / `shouldPersistSelection`）と保存キー（`selectedVehicleStorageKey`）。純粋関数 |
| `lib/analyze.ts` | `/api/analyze` の純粋ヘルパーと型。import するのは依存のないドメインモジュール（`lib/types.ts` / `lib/dates.ts` / `lib/calculations.ts`）だけ |
| `lib/calculations.ts` | `calculateFuelMetrics`（燃費・単価の計算） |
| `lib/fillChain.ts` | 給油の連鎖計算 `applyFillChain`（オドメーターの差分・部分給油の合算・記録漏れでの連鎖切断）と、燃料種別・距離の入力方式の判定・既定値補完（`normalizeRecord` / `normalizeVehicle`）、フォームのプレビュー（`previewInChain`）。純粋関数（[10 章](#10-給油の連鎖計算fill-chain)） |
| `lib/stats/` | 統計ページの純粋な集計ロジック。`period` / `summary` / `series` / `prices` / `stationRows` / `model` に分割し、`index.ts` から再エクスポート（`@/lib/stats`）（[11 章](#11-統計)） |
| `lib/stations.ts` | スタンド名の正規化（`normalizeStationName`）、ブランド判定（`detectBrand` と辞書 `STATION_BRANDS`）、グルーピングキー（`stationKey`）。純粋関数 |
| `lib/recordFilters.ts` | 車両・未分類の判定と、記録一覧の並び順（`sortRecordsByDateDesc`。日付の無い・不正な記録は最後）。純粋関数 |
| `lib/backup.ts` | バックアップ JSON の組み立て・検証（`parseBackup`）・復元計画（`planRestore` / `finalizeRestoreRecords`）。純粋関数 |
| `lib/restore.ts` / `lib/useRestoreRunner.ts` | 復元・取り込みの実行手順 `executeRestore`（データ操作は引数で受け取る。node でテスト可能）と、それを設定画面の UI（処理中フラグ・進捗・toast）につなぐフック（[8 章](#実行の共通化)） |
| `lib/csv.ts` | CSV の組み立て・エスケープ・ダウンロード。履歴画面の CSV 出力と設定画面の全車両 CSV で共有 |
| `lib/importers/fuelio.ts` / `lib/importers/fuellensCsv.ts` / `lib/importers/genericCsv.ts` | CSV の取り込み（Fuelio / FuelLens / 列を選ぶ汎用 CSV → バックアップ形式）。純粋関数 |
| `lib/useVehicles.ts` / `lib/useFuelRecords.ts` / `lib/useRecordForm.ts` | データフックとフォーム状態（[4 章](#4-フック-api)）。フォームの純粋なヘルパーは `lib/recordDraft.ts` |
| `lib/useBackdropClose.ts` | モーダルの背景クリックで閉じるハンドラ（ドラッグでの誤閉じを防ぐ） |
| `lib/data/` | データアダプタ層（[2 章](#データアダプタ層libdata)）。`types.ts`（`RecordStore` / `VehicleStore` / `DataError`）、`localStore.ts`（localStorage の実装と `LOCAL_*` キー・`writeLocalJson`）、`cloudStore.ts`（Supabase の実装と `ensureDefaultVehicle` / `ensureUserRow` / `withStatus`）、`withOutage.ts`（`withOutageHandling` / `withCache`）、`cloudBootstrap.ts`（移行 → 既定車両の確保をタブ内で 1 回）、`primedVehicles.ts`（取得済みの車両一覧を最初の `list()` に 1 回だけ返す）、`useDataStores.ts`（ログイン状態でストアを選ぶフック）、`initialAuth.ts` / `initialAuthContext.tsx`（サーバーの初期認証状態・Clerk の読み込み前の判定・キャッシュの先行表示）、`accountDeletion.ts`（アカウント削除のクラウドのデータの削除 `deleteOwnData`）、`columns.ts` / `scope.ts`（列の検証・パッチ、一覧の範囲。純粋関数） |
| `lib/migrateLocalData.ts` | ローカル → クラウドの移行（[5 章](#5-ローカル--クラウド移行)）。`LOCAL_*` / `writeLocalJson` / `CrossTabLockError` は互換のため再エクスポート |
| `lib/crossTabLock.ts` | ユーザー単位のクロスタブ排他ロック `withCrossTabLock`（Web Locks + localStorage リース）と `CrossTabLockError` |
| `lib/supabaseClient.ts` | ユーザーごとの Supabase クライアント（Clerk JWT 付き） |
| `lib/supabaseHealth.ts` | 障害の分類、閲覧専用モード、キャッシュ、再試行（[6 章](#6-障害時の動作)） |
| `lib/supabase/errors.ts` / `outage.ts` / `retry.ts` / `cache.ts` | `supabaseHealth.ts` の実体。errors = 失敗の分類とエラーメッセージ（純粋関数。`migrateLocalData.ts` は `lib/supabase/` のうちここだけを import）、outage = 障害状態の記録・通知・`useSupabaseOutage`、retry = 再試行イベントと自動再試行、cache = per-user キャッシュ。`supabaseHealth.ts` は互換用の再エクスポート |
| `lib/format.ts` | 表示用の純粋フォーマット（`efficiencyNullReason` / `formatOdometer` / `formatKm` / `formatPriceDiff`、金額の `formatInt`（3 桁区切り）/ `formatYenSymbol`（「¥4,920」）、日付の `formatJaDate`（「2026年10月26日」）） |
| `lib/numericField.ts` / `lib/jsonLd.ts` | 公開の計算ツールの数値欄の検証（`parsePositiveField` / `parseIntInRange`。読み取りは `parseDraftNumber`、文言は「{欄名}は〜で入力してください」）と、JSON-LD の文字列化 `jsonLdString`（`<` をエスケープ） |
| `lib/singleFlight.ts` | 実行中の Promise をキーごとに共有する `singleFlight`（`ensureUserRow` / `ensureDefaultVehicle` / `migrateLocalData`） |
| `lib/home/` | ホーム画面の表示用の純粋関数。`hero`（ヒーローのモデルと前回比）/ `gauge`（燃費メーターの目盛りと円弧の座標）/ `month`（今月の集計）/ `recent`（最近の記録の行と日付の書式）。フックは `useCurrentMonthKey` / `useTodayKey`（いまの月 / 今日。画面に戻ってきたときに読み直す）だけ |
| `lib/history/` | 履歴画面の純粋関数。`recordList`（年・月の絞り込み・並べ替え・数値の書式・行の DOM id と `#record-<id>` の解析）/ `groupByMonth`（月ごとのまとまりと合計） |
| `lib/importers/csvParse.ts` | CSV 取り込みの共有プリミティブ（`decodeCsvBytes` / `parseCsvRows` / `parseCsvNumber` / `parseFlexibleDate` / `hashString` / `isBlankRow`）。`fuelio.ts` は互換のため再エクスポート |
| `lib/scan/` | メイン画面のスキャン。`analyzeClient.ts`（`compressToDataUrl` / `requestAnalyze` / `buildAnalyzeRequestBody`。1 枚と 2 枚の本文を組み立てる。React に依存しない I/O）、`shortcuts.ts`（`?action=` の判定 `resolveShortcutAction` / `shortcutReadinessOf`、スキャンメニューの可否 `scanMenuAvailabilityOf`。純粋関数）、写真の一括読み取りの `batch.ts`（上限・ペース配分・Retry-After・重複の可能性・文言。純粋関数）と `batchController.ts`（キュー。React に依存しない）、フック `useScanPipeline` / `useBatchScan` / `useImageDropPaste` / `useShortcutActions`（[メイン画面の構成](#メイン画面の構成app)、[写真の一括読み取り](#写真の一括読み取り旧レシート)） |
| `lib/promo/` | 解析待ちの提携先の紹介（PR）。`scanWait.ts`（設定 `SCAN_WAIT_PROMOS` と表示判定 `decideScanWaitPromo`。バイクはバイク保険・車は自動車保険・端末ごとに 7 日に 1 回・一括読み取り中は出さない・解析開始から 1.5 秒後。純粋関数）、`useScanWaitPromo`（解析が終わると自動で閉じる）。表示は `components/ScanWaitPromoModal.tsx`（「PR」表示・`rel="sponsored"`）。`toolPage.ts` は公開ツールページの計算結果の下に出す PR（設定 `TOOL_PAGE_PROMOS`、出光でんきの値引き額 `fuelDiscountSavings` = min(給油量, 100 L) × 2 円（値引きの無い提携先は `discountYenPerL` を持たず額の文を出さない）、/gas-cost は `findToolPagePromo` が並び順でリンクの入っている先頭を選ぶので、出光でんきのリンクが入るまではインズウェブ（`insweb-car-gas-cost`）・金額まで計算できていなければ出さない、/annual-gas-cost は `annualGasCostPromo` が月間走行距離 500 km 以下ならエンキロ・超えるならインズウェブ・金額まで計算できていなければ出さない。計算機の無い /expense には法人・個人事業主向けのガソリンカード（ETC協同組合、`etc-kumiai-fuel-card`）を CSV の節の下に、区間ページ /route-gas-cost/[slug] にはじゃらんnet（`routePagePromo`、`jalan-route`。page は `/route-gas-cost`）を金額の図の下に 1 回だけ出す（一覧の /route-gas-cost には置かない）。この 2 件は広告主の NG 語（審査なし・ブラック・スタンドのブランド名・発行・申し込み、じゃらんnet は公式・最安・最大級など）を本文・リンク文言に含めないことを `tests/toolPagePromo.test.ts` で確かめる。純粋関数）で、表示は `components/ToolPagePromoCard.tsx`（`href` が null の間は何も出さない。「PR」・`rel="sponsored noopener"`・`promo_impression` / `promo_click` に `page` を付ける） |
| `lib/nationalGasPrice.ts` | 全国平均のガソリン価格 `NATIONAL_GAS_PRICE`（資源エネルギー庁の週次調査。レギュラー・ハイオク・軽油・調査日・出典）。`/gas-cost` の例の単価 `EXAMPLE_PRICE` / `EXAMPLE_HIGH_OCTANE_PRICE` の元で、`/warikan`・`/annual-gas-cost`・`/route-gas-cost` の例もこれに従う。`.github/workflows/update-gas-price.yml` が毎週 `scripts/update-gas-price.mjs` で更新し PR を作る（[operations.md 4-8](./operations.md#4-8-全国平均のガソリン価格の更新)） |
| `lib/appQr.ts` / `components/AppQrHandoff.tsx` | 公開ツールページの「アプリを使う」の枠に添える `/app` の QR コード。`qrcode-generator` でサーバー描画の SVG にし、`@media (hover: hover) and (pointer: fine)` の端末（パソコン）でだけ見せる |
| `lib/useRecordEditing.ts` | 記録の編集・手動入力のフォームの開閉と保存（重複確認・toast・車両切り替えで閉じる）。/app と /history で共用 |
| `lib/manualPrefill.ts` | 手動入力の事前入力 `/app?action=manual&distance=…&amount=…&cost=…` の組み立て（`buildManualPrefillHref`。`/calc` から）・解析（`parseManualPrefill`。信頼できない入力として検証）・車両の入力方式への当てはめ（`prefillToRecord`）。純粋関数（[燃費計算ページ](#燃費計算ページcalc)） |
| `lib/shareInbox.ts` | Web Share Target の受け取り箱。Service Worker が IndexedDB に置いた共有画像を、トークン一致かつ 10 分以内のときだけ取り出して削除する（`takeSharedImage` / `clearSharedImage`。[9 章](#9-pwa)） |
| `public/sw.js` | Service Worker。Web Share Target（POST `/share`）の受け取り、給油のお知らせの `push` / `notificationclick`、`/_next/static/` のキャッシュ（cache-first）（[9 章](#9-pwa)） |
| `components/ServiceWorkerRegister.tsx` | `public/sw.js` を登録する（本番ビルドのみ。開発中は `NEXT_PUBLIC_ENABLE_SW=1` で有効化）。`app/layout.tsx` にマウント |
| `public/icons/` / `public/apple-touch-icon.png` | PWA アイコン（`icon-192.png` / `icon-512.png` / `icon-maskable-512.png` と 180x180 の apple-touch-icon）。`scripts/generate-icons.mjs` が生成 |
| `scripts/generate-icons.mjs` | `app/icon.svg` から PWA アイコンを生成するスクリプト（`node scripts/generate-icons.mjs`） |
| `scripts/indexnow.mjs` | 本番のサイトマップの URL を IndexNow に送る（[operations.md 4-7](./operations.md#4-7-indexnowbingyahoo-japan-への更新通知)） |
| `scripts/update-gas-price.mjs` | 資源エネルギー庁の結果詳細版（xlsx）から全国平均のレギュラー・ハイオク・軽油を読み、新しい調査日なら `lib/nationalGasPrice.ts` を書き換える（`--dry-run` あり）。xlsx は Node 標準の zlib で展開する（追加の依存なし）。解析は純粋関数で `tests/updateGasPrice.test.ts` がテストする |
| `tests/*.test.ts`、`tests/data/*.test.ts` | Vitest の単体テスト（`node` プロジェクト、`environment: "node"`。対象は `lib/` の関数。`tests/data/` はデータアダプタ層で、偽の Supabase クライアントと Map の Storage は `tests/data/fakeSupabase.ts`） |
| `tests/components/*.test.tsx`、`tests/setup/` | Vitest のコンポーネントテスト（`dom` プロジェクト、jsdom + Testing Library。セットアップは `tests/setup/dom.ts`） |
| `supabase/migrations/*.sql` | スキーマ・RLS・keepalive・給油の連鎖計算用の列（`0004_fill_chain.sql`）・記録の入口（`0005_record_source.sql`）・給油のお知らせの購読（`0006_push_subscriptions.sql`）（冪等）。手順は [supabase/README.md](../supabase/README.md) |
| `docs/` | このドキュメント群。連鎖計算の仕様は [design-fill-chain.md](./design-fill-chain.md) |
| `.github/workflows/` | `ci.yml`（CI）、`supabase-keepalive.yml`（keepalive の予備経路）、`indexnow.yml`（本番デプロイ後の IndexNow 通知）、`update-gas-price.yml`（全国平均のガソリン価格の週次更新 PR） |
| `proxy.ts` | Clerk ミドルウェア。Next.js 16 ではファイル名が `proxy.ts`。全ルートを公開のままにしている |
| `vercel.json` | Vercel Cron の定義 |
| `next.config.ts` | `agentRules: false`（`next dev` による CLAUDE.md の自動生成を無効化） |
| `csv/` | 個人の給油記録・DB バックアップ置き場（`.gitignore` 済み。コミットしない） |

## 2. データフロー

保存先はログイン状態で切り替わります。データを更新する処理は必ず両方の経路を実装します
（`lib/data/` の `RecordStore` / `VehicleStore` に操作を足し、local と cloud の両実装を書く。下の[データアダプタ層](#データアダプタ層libdata)）。

| 状態 | 保存先 | 備考 |
|---|---|---|
| 未ログイン | ブラウザの localStorage（`fuel_lens_vehicles` / `fuel_lens_data`） | その端末・ブラウザのみ。AI 解析は `TRIAL_COOKIE_SECRET` が設定されていれば端末ごとに 3 回までのお試しだけ（[api-analyze.md](./api-analyze.md#未ログインのお試し読み取り)） |
| ログイン中 | Supabase（ブラウザから anon キー + Clerk JWT で PostgREST に直接アクセス） | RLS で自分の行だけに制限。正常に読めた一覧は障害時用に localStorage へキャッシュ |

- 未ログインでも画面は表示・操作できます（`proxy.ts` は全ルートを公開のままにしている）。
  AI 解析だけは `/api/analyze` がログインを要求します（例外は、`TRIAL_COOKIE_SECRET` が設定されているときの未ログインのお試し読み取り。端末ごとに 3 回まで）。
- ログインすると、`useVehicles` / `useFuelRecords` の最初の読み込みの前にクラウドの初期化（`lib/data/cloudBootstrap.ts`）が走り、
  `migrateLocalData` でローカルの記録をクラウドへ移してから既定車両を確保します（[5 章](#5-ローカル--クラウド移行)）。
- スキャンの流れ: 画像を 0.8MB 以下・長辺 1200px の JPEG に圧縮 → `POST /api/analyze` → 確認シートで確認・修正 →
  同じ日付・給油量・支払総額の記録があれば確認ダイアログ → `addRecord`。解析結果を自動保存することはありません。
  未ログインのお試し読み取りも同じ流れで、保存先はこのブラウザ（`localStore.ts`。ログインすると `migrateLocalData` でアカウントへ移る）。
  残り回数はレイアウトがサーバーで HttpOnly の Cookie から読んだ初期値（`lib/scan/trialContext.tsx` の `TrialProvider`）を、
  `/api/analyze` の `X-Trial-Remaining` で更新する表示用の写しです（判定はサーバーだけ）。
  - **レシートとメーターを別々に撮る**（1 枚に収まらないとき）: スキャンメニューの「レシートとメーターを別々に撮る」で
    `TwoPhotoScanSheet` を開き、1. レシート → 2. メーターの順に撮影またはアルバムから選ぶ（それぞれ撮り直し・選び直し、2 枚そろえば入れ替え、メーターを外す）→
    「2枚を読み取る」で 2 枚を 1 枚 0.6MB 以下に圧縮し（順に 1 枚ずつ）、**1 回の** `POST /api/analyze`（`images: [{ role: "receipt" }, { role: "meter" }]`）で送る →
    確認シート（レシートとメーターのサムネイルを並べる。項目と保存の流れは 1 枚のときと同じ）。
    メーターが無いときは「メーターなしで読み取る」でレシートだけを従来の 1 枚の形で送ります（メーターの値は読めずに null になり、確認シートで「要確認」になる）。
    ちょうど 2 枚の写真を選んだ・ドロップ・貼り付けしたときに「レシートとメーターの組として読む」を選んだ場合も、選んだ順にレシート / メーターを入れた状態でこのシートを開きます（読み取りは「2枚を読み取る」を押したときだけ）。
    メーターの撮り方の案内は車両の距離の入力方式（トリップ / オドメーター）に合わせ、読み取り値の使い分けは 1 枚のときと同じく確認シートが行います。
  写真を 3 枚以上選んだとき（2 枚なら「2件の給油として一括で読む」を選んだとき）は同じ流れを 1 枚ずつ順に繰り返します（[写真の一括読み取り](#写真の一括読み取り旧レシート)）。
- **最初の描画（初期認証状態とキャッシュの先行表示）**: アプリ画面のレイアウト（`app/(app)/layout.tsx`）がサーバーで Clerk の `auth()` を読み、
  `{ signedIn, userId }` を `InitialAuthProvider`（`lib/data/initialAuthContext.tsx`）でクライアントへ渡します。判定は純粋関数 `resolveAuth`（`lib/data/initialAuth.ts`）で、
  使うのは Clerk（clerk-js、数百 KB + Frontend API の往復）の読み込みが終わるまでの間だけです。読み込み後は常に Clerk の値が優先します。
  - サーバーが未ログイン、かつ Clerk のクライアント Cookie `__client_uat`（サフィックス付きも）が無いか `0` → `useDataStores` は `isLoaded: true`・ローカルのストアを返し、
    Clerk を待たずに読み込みます（スケルトンを早く抜ける）。サーバーの「未ログイン」だけでは信用しません: Clerk の handshake はドキュメントの読み込みでしか起きないため、
    セッショントークンが期限切れのまま RSC の遷移（例: `/calc` に滞在 → `<Link href="/app">`）をすると、ログイン中でもサーバーは未ログインと判定します。
    `__client_uat` が 0 より大きい（ログイン中かもしれない）・読めない（SSR・ハイドレーション中）ときは不明として従来どおり Clerk を待ちます（`clientUatIndicatesSignedIn`）。
    両方が未ログインを示しても Clerk がのちにログイン中と言えば、その時点でクラウドへ切り替わります（それまでの書き込みはローカルへ行く。未ログインの判定と同じ扱い）。
  - サーバーがログイン中 → ネットワーク（Supabase はトークンが要る）と書き込みは Clerk を待ちます（その間 `stores` は `null`）。ただし、その `userId` が
    この端末のキャッシュの持ち主（`syncCacheOwner` が記録する `fuel_lens_cache_owner`。`readCacheOwner`）と一致すれば、`cachePreview` で最後に同期した一覧
    （`fuel_lens_cache_vehicles_<userId>` / `fuel_lens_cache_records_<userId>_<vehicleId>`）を先に表示します（フックの `previewing: true`）。
    Clerk の読み込み後の通常の読み込みは、同じユーザー・同じ範囲なら `loading` を立てずに一覧を置き換えます（スケルトンに戻さない。失敗時の扱いは通常どおり）。範囲が変わったら通常どおりスケルトンにします。
    Clerk が別のユーザー・未ログインと言ったとき、または読み込み前の再実行でキャッシュが無くなったときは、応答を待たずに先行表示を消して読み込み中に戻します。
    持ち主が違う・記録が無い・サーバーの値が不明なら何も出さず、従来どおり Clerk を待ちます。
  - `previewing` の間は `useVehicleScope` の `readOnly` が true（書き込みのボタンは無効。ストアも無いので呼べば日本語エラー）、
    ホームの撮影・手動入力・`?action=` は読み込み中と同じ扱い、設定画面のパネルは読み込み中です。「閲覧専用（クラウド接続待ち）」の注記は障害のときだけ出します（`readOnly && !previewing`）。
  - **Clerk の読み込み後に画面を開いたとき**（タブの切り替え。ページごとにフックは作り直される）も、ログイン中ならこのユーザーのキャッシュ
    （`CachedVehicleStore.cached()` / `CachedRecordStore.cached(scope)`）を先に表示し、裏で読み込んだ一覧で置き換えます（stale-while-revalidate。スケルトンに戻さない）。
    こちらは `previewing` ではなく通常の表示で、書き込みもできます（ストアは準備済み。書き込み中に一覧の読み込みが実行中なら読み直す従来の仕組みがそのまま効く）。
    使うのはそのフックのインスタンスがまだクラウドから一覧を読めていない間だけで、キャッシュが無ければ従来どおりスケルトンです。失敗時の扱い（障害・日本語エラー・キャッシュの閲覧専用表示）は変わりません。
  - `syncCacheOwner` は従来どおり Clerk の確定値（`authLoaded`）を待って呼びます。移行（`migrateLocalData`）は従来どおりクラウドの初期化からだけ走ります。
  - `auth()` を読むため `/app`・`/history`・`/stats`・`/settings` はリクエストごとの描画（ビルド出力の `ƒ`）です。公開ページ（`/`・`/calc`・`/gas-cost`・`/warikan`・`/route-gas-cost`（区間ごとのページは SSG）・`/annual-gas-cost`・`/fuel-convert`・`/expense`・`/fuelio`・`/fuel-log`・`/fuel-log-excel`・`/privacy`・`/terms`）は静的のままです。
- 選択中の車両 ID は localStorage に保存します。未ログイン時は `fuel_lens_selected_vehicle_id`、ログイン時はユーザーごとの `fuel_lens_selected_vehicle_id_<userId>` を使い、保存値が現在の車両一覧に無い場合は既定車両へフォールバックして保存値を書き換えます。

### データアダプタ層（`lib/data/`）

フック（`useVehicles` / `useFuelRecords`）は保存先ごとの処理を持たず、ストアを選んで呼び、状態（`loading` / `error` / 一覧）・楽観更新・連鎖計算・イベント・選択の保存だけを受け持ちます。

```
useVehicles / useFuelRecords
  └ useDataStores()  … 未ログイン: createLocalStores()（localStorage）
                       ログイン:   withCache(withOutageHandling(createCloudStores(supabase, userId)))
                                   + bootstrap（cloudBootstrap: 移行 → 既定車両。タブ内で 1 回）
```

| モジュール | 役割 |
|---|---|
| `types.ts` | `RecordStore`（`list(scope)` / `listAll()` / `add` / `addMany(inputs, onProgress?)` / `update` / `remove` / `removeByVehicle(vehicleId, { includeUnclassified })`）と `VehicleStore`（`list` / `add` / `addMany` / `update` / `remove`）。`RecordScope = { vehicleId, includeUnclassified }`。エラーの型 `DataError`（日本語の `message`、`status` / `code` / `outage`、一括追加の途中失敗では `done` / `created`）と、生の層が一括追加の途中失敗を知らせる `PartialWriteError` |
| `localStore.ts` | `createLocalStores(storage?)`。キー `fuel_lens_data` / `fuel_lens_vehicles`、ID（記録 `Date.now()`、復元 `restored-<時刻36進>-<連番>`、車両 `local-vehicle-<時刻>`）、車両が無ければ `default-car`、未分類の保存先は `default-car`、既定車両の削除で未分類も削除。保存失敗は日本語の Error（`writeLocalJson`） |
| `cloudStore.ts` | `createCloudStores(supabase, userId)`。生の層で、失敗は `status` 付きの Supabase エラーをそのまま投げる（保存前の検証だけ日本語の `DataError`）。クエリの詳細は下 |
| `withOutage.ts` | `withOutageHandling(store, { isReadOnly, onFailure, onRecover })`: 分類 → `setOutage` → 日本語の `DataError` への変換と、書き込み前の閲覧専用ガードを 1 か所で行う（`list` の成功で `clearOutage`）。`withCache(store, { key })`: `list` の成功でキャッシュを書き、成功した書き込みも反映する。読み込み失敗時はフックが `cached()` で最後に同期した一覧を表示する |
| `cloudBootstrap.ts` | `bootstrapCloud(supabase, userId, deps?, { force? })`: `migrateLocalData` → `ensureDefaultVehicle` を userId ごとにタブ内で 1 回（[5 章](#5-ローカル--クラウド移行)）。結果は取得済みの車両一覧（`vehicles`）を運び、直後の最初の `vehicles.list()` はそれを使い回す（2 回目の GET を発行しない。`primedVehicles.ts`） |
| `initialAuth.ts` / `initialAuthContext.tsx` | サーバーの初期認証状態（`InitialAuth`）と、Clerk の読み込み前の判定 `resolveAuth`、キャッシュの先行表示 `createCachePreview`（持ち主を読むたびに確認）。`InitialAuthProvider` / `useInitialAuth` / `useResolvedAuth`（画面の「未ログイン」表示用）。上の「最初の描画」 |
| `useDataStores.ts` | ログイン状態に応じたストア（クラウドは userId・getToken ごとにメモ化）。Clerk の読み込み前はサーバーの初期認証状態で補い（`isLoaded` / `authLoaded` / `cachePreview`）、保存先を決められない間は `stores: null`。フックのアンマウント・ユーザー切り替え後に届いた応答ではキャッシュを書かない。ストアのほかに、クラウドは `deleteAccountData()`（アカウント削除の 1 段目）、ローカルは `clearAll()`（この端末のデータの削除。`clearLocalData`）を持つ（[アカウント削除](#アカウント削除)） |
| `accountDeletion.ts` | `deleteOwnData(supabase, userId)`: 利用者自身の JWT（RLS）で記録 → 車両 → `users` 行の順に削除し、記録・車両が 0 件になったことを確かめる（残っていれば `DataError`（`DELETE_INCOMPLETE_CODE`））。冪等 |
| `columns.ts` / `scope.ts` | `pickRecordColumns`（保存する列のホワイトリストと検証）、`sanitizeVehicleSettings`、`applyRecordPatch` / `applyVehiclePatch`、`recordScopeOf` / `matchesRecordScope`（判定は `lib/recordFilters.ts` の `matchesVehicleScope`。`matchesSelectedVehicle` と同じ実装） |

クラウドのクエリ（`cloudStore.ts`）:

- 記録の一覧: `fuel_records` を `date` の降順で取得し、`vehicle_id.eq.<uuid>`、既定車両なら `.or(vehicle_id.eq.<uuid>,vehicle_id.is.null)`（UUID を検証してから埋め込む。UUID でなければクエリを発行せず、日本語の検証エラー `DataError`（`VALIDATION_CODE`）を投げる。`[]` を返すと「読み込み成功」として障害の解除と空のキャッシュ書き込みが起きるため。フックは事前に `isUuid` で確認する）。
- 全件（`listAll`）: `user_id` で絞り、`date` 降順 → `id` 昇順で 1,000 件ずつ、空のページが返るまで読む（max-rows が小さくても欠けない）。
- 追加: `pickRecordColumns` の列だけを `user_id` / `vehicle_id` 付きで insert（`created_at` は DB の既定値）。一括追加は 100 件ずつ `defaultToNull: false` で、`created_at` を全行に正規化して送る。
- 車両: 一覧は `created_at` → `id` の昇順（1 台も無ければ「メインカー」を作成）。一括追加は 1 台ずつ入力順に `.select().single()`。
- 車両の削除: フックが `removeVehicleWithRecords`（`localStore.ts`）で、記録 → 車両の順に削除する（既定車両なら `vehicle_id` が null の記録も）。途中で失敗しても車両が残るので再試行で続きから消せる。未ログインだけは逆順（下の `deleteVehicle`）。

両ストアの戻り値は型注釈（`DataStores`）で `RecordStore` / `VehicleStore` を満たすことを確認しているので、片方の経路だけに操作を足すと typecheck が失敗します。

## 3. データモデル

定義は `supabase/migrations/0001_schema_and_rls.sql` にあり、連鎖計算用の列は `0004_fill_chain.sql`、記録の入口（`source`）は `0005_record_source.sql` で追加しています。

| テーブル | 主な列 | 備考 |
|---|---|---|
| `users` | `id`（text、Clerk userId）, `email`（null 可）, `updated_at` | Clerk ユーザーのミラー。`UserSync` が upsert する |
| `vehicles` | `id`（uuid）, `user_id`, `name`, `type`（`car` / `bike`）, `created_at`, `distance_mode`, `default_fuel_type` | `type` は CHECK 制約。`distance_mode` / `default_fuel_type` は `0004` で追加（下表） |
| `fuel_records` | `id`（uuid）, `user_id`, `vehicle_id`（uuid、null 可）, `date`, `total_distance`, `fuel_amount`, `total_cost`, `price_per_unit`, `fuel_efficiency`, `gas_station`, `created_at`, `odometer`, `is_full`, `missed_previous`, `fuel_type`, `memo`, `source` | `total_distance` は区間距離（トリップモードは入力値、オドメーターモードは導出値）。`odometer` 〜 `memo` の 5 列は `0004`、`source` は `0005` で追加（下表） |
| `keepalive` | `id`（常に 1）, `last_ping`, `source` | 自動停止対策のハートビート（`0002`）。アプリからは触らない |
| `push_subscriptions` | `id`（uuid）, `user_id`, `endpoint`, `p256dh`, `auth`, `enabled`, `created_at`, `updated_at`, `last_notified_record_id`, `last_notified_at` | 給油のお知らせの購読（端末ごとに 1 行。`0006`）。利用者は自分の行の読み取り・追加・削除だけ（update 権限なし）。`enabled` と `last_notified_*` はサーバー（service_role）だけが書く（[給油のお知らせ](#給油のお知らせweb-push)） |

`0004` で追加した列（すべて冪等な `add column if not exists`。既存行は書き換えず、既定値として読まれる）:

| テーブル | 列 | 型 | 既定 | 意味 |
|---|---|---|---|---|
| `fuel_records` | `odometer` | numeric null | null | 給油時の積算距離（km）。オドメーターモードの新規手動入力では必須。編集・スキャン保存では未入力可（持ち越し行になる） |
| `fuel_records` | `is_full` | boolean | `true` | 満タン給油か。`false` は部分給油 |
| `fuel_records` | `missed_previous` | boolean | `false` | この給油の前に記録し忘れた給油がある。`true` なら連鎖を切る |
| `fuel_records` | `fuel_type` | text null | null | `regular` / `premium` / `diesel` / `other`。null は未指定 |
| `fuel_records` | `memo` | text null | null | 自由記述（200 文字まで） |
| `fuel_records` | `source` | text null | null | 記録の入口（`0005`）: `scan` / `batch` / `pair` / `manual` / `calc` / `import` / `restore`。null は不明（`0005` より前の記録）。利用状況の計測用で、**画面に出さず、計算（`applyFillChain`）にも使わない** |
| `vehicles` | `distance_mode` | text | `'trip'` | `trip`（トリップメーターの区間距離を入力）/ `odometer`（積算距離を入力し差分で区間を出す） |
| `vehicles` | `default_fuel_type` | text null | null | 新規記録の燃料種別の初期値 |

- `fuel_type` / `memo` の長さ / `distance_mode` / `default_fuel_type` は CHECK 制約です（`NOT VALID` で追加するので、新規行・更新行のみ検証）。
  `0004` を適用する前の DB に新しい列を送ると PostgREST が「列が無い」エラー（PGRST204）を返すため、アプリより先に適用します。
  アプリは読み込んだ行の新しい列を既定値で補います（`normalizeRecord` / `normalizeVehicle`）。
- `source` は `RecordSource`（`lib/types.ts`）。CHECK 制約は「null か 20 文字以下」だけなので、値を増やしても DB の変更は要りません。
  アプリは知らない値を `sanitizeRecordSource` で null にします（読み込み・保存・バックアップの検証で共通）。**`0005` はアプリが `source` を送るリリースより前に適用します**。
  `source` を設定する入口: スキャン確認シートの保存 = `scan`（1 枚）・`pair`（レシートとメーターの 2 枚）、一括読み取りの確認シートの保存 = `batch`、手動入力 = `manual`、燃費計算ページから引き継いだ手動入力 = `calc`
  （`useRecordEditing.startManualEntry(initial, { source })`）、CSV の取り込み（Fuelio / FuelLens / 汎用） = `import`、バックアップの復元 = 元の値（無い・不明なら `restore`）。
  `source` は作成時に決まり、更新（`pickUpdateColumns` / `applyRecordPatch`）では変えません（編集で消えない）。CSV 出力には含めません（利用者向けの出力で、取り込み時は `import` になるため）。
- `total_distance`（オドメーターモード）と `fuel_efficiency` の保存値は信頼しません。読み取り時に必ず再計算して上書きします（[10 章](#10-給油の連鎖計算fill-chain)）。
- 外部キーはすべて `ON DELETE CASCADE` です（`fuel_records.vehicle_id` → `vehicles`、`vehicles.user_id` / `fuel_records.user_id` / `push_subscriptions.user_id` → `users`）。
- `fuel_efficiency` と `price_per_unit` は、保存時にクライアントが `calculateFuelMetrics` で計算した値です
  （燃費は小数第 2 位、単価は 0.1 円/L 単位に丸める）。表示する燃費は読み取り時の連鎖計算の結果です（保存値は参考）。単価の表示は `formatPricePerUnit` で常に小数第 1 位まで出す（旧仕様の整数値も `160.0` と表示）。

### 既定車両と未分類

- **既定車両** は車両一覧の先頭（`vehicles[0]`）です。クラウドでは `created_at` が最も古い車両
  （`created_at` → `id` の昇順で取得）、ローカルでは配列の先頭（通常は `default-car`）です。
  ログイン時に車両が 1 台もなければ「メインカー」を自動作成します（`ensureDefaultVehicle`）。
- **未分類** の記録は、`vehicle_id` が `null`・空文字・ローカル既定車両（`default-*`）のものです（`isUnclassifiedRecord`）。
  既存 DB で存在しない車両を指していた記録は、`0001` が `null` に更新しています。
- 未分類の記録は **既定車両を選択しているときだけ** 表示・集計します（`matchesSelectedVehicle`）。
  常に表示すると、車両が複数あるとき全車両で重複表示・重複集計されるためです。
- ログイン中は `vehicle_id: null` で保存しません（選択中の車両 ID が UUID でなければ `addRecord` は日本語エラーを投げる）。
- 車両を削除すると、その車両の記録も削除します（アプリ側で先に削除し、DB 側も `ON DELETE CASCADE`）。
  既定車両を削除するときは、そこに表示されている未分類の記録も削除します。最後の 1 台は削除できません。

## 4. フック API

### `useVehicles()`（`lib/useVehicles.ts`）

戻り値: `vehicles`, `selectedVehicleId`, `loading`, `error`, `outage`, `readOnly`, `setSelectedVehicleId`,
`addVehicle(name, type, settings?)`, `addVehicles(items)`, `updateVehicle(id, name, type, settings?)`, `deleteVehicle(id)`, `refreshVehicles()`。

- ログイン中は一覧を読む前にクラウドの初期化（`migrateLocalData` → `ensureDefaultVehicle`。タブ内で userId ごとに 1 回）を待ちます。
  一覧は `VehicleStore.list()`（1 台も無ければ既定車両を作成）です。初期化の結果が取得済みの車両一覧を運ぶので、その直後の最初の `list()` は再取得せず使い回します（`lib/data/primedVehicles.ts`）。
- 読み込みに失敗したときはローカルの既定車両へフォールバックせず、最後に同期した一覧（キャッシュ）を表示します。
- `settings` は `VehicleSettings`（`{ distance_mode?, default_fuel_type? }`）。省略したキーは、追加ではトリップ / 未指定、更新では変更なしです。
  不明な値は `sanitizeVehicleSettings` が捨てます。更新は名前・種別・設定を 1 回の update で保存します。方式の切り替えでは、オドメーター → トリップのときだけ、先にその車両の記録の `total_distance` へ連鎖計算の区間距離を書き戻します（`planDistanceWriteBack`。[design-fill-chain.md 4 章](./design-fill-chain.md#車両管理モーダル)）。それ以外の切り替えでは記録を変更せず、表示は読み取り時に再計算されます。
- 読み込んだ車両（ローカル・クラウド・キャッシュ）は `normalizeVehicle` で新しい列を補います（`0004` 適用前の DB でも動く）。
- `addVehicles(items: ({ name, type } & VehicleSettings)[])`（復元用）は車両をまとめて追加し、作成した `Vehicle[]` を返します。
  未ログインでは `local-vehicle-<時刻>-<連番>` の ID でローカルに追加し、ログイン中は 1 台ずつ入力順に insert します（閲覧専用中は日本語エラー。途中で失敗しても作成済みの車両は一覧に反映）。
- `deleteVehicle` は `removeVehicleWithRecords` で `RecordStore.removeByVehicle`（既定車両なら未分類の記録も）と `VehicleStore.remove` を呼び、`fuel_records_changed` を発火します。
  順序は保存先で異なります: ログイン中は記録 → 車両。未ログインは縮めた車両の一覧を先に書き（容量超過なら何も変わらず、記録も残る）、その後に記録を削除します（記録の削除に失敗しても車両の削除は続け、console にだけ出す）。
- 未ログイン時の localStorage への保存（`addVehicle` / `updateVehicle` / `deleteVehicle`）は、画面の一覧を変える前に `writeLocalJson`（`lib/data/localStore.ts`）で行います。
  容量超過などで保存できなければ「ブラウザの保存領域がいっぱいです。…」の日本語エラーを投げ、一覧は変えません（英語の `DOMException` は console にだけ出す）。
- 選択中の車両は `lib/vehicleSelection.ts` の `pickSelected`（保存値が一覧に無ければ先頭の車両）で決め、ずれたときだけ保存し直します。

### `useFuelRecords(selectedVehicleId?, defaultVehicleId?, { enabled?, vehicles? })`（`lib/useFuelRecords.ts`）

戻り値: `records`（日付の降順）, `loading`, `error`, `outage`, `readOnly`, `addRecord`, `addRecords(items, { onProgress })`, `updateRecord`, `deleteRecord`, `fetchAllRecords()`, `refresh()`。

- 呼び出し側は `defaultVehicleId` に `vehicles[0]?.id`、`enabled` に `!vehiclesLoading`、`vehicles` に `useVehicles` の `vehicles` を渡します。
  `vehicles` は連鎖計算で各車両の `distance_mode` を知るために使い、省略時と一覧に無い車両はトリップモードとして扱います。
- `records` は保存値ではなく、`applyFillChain` を適用した導出値です。内部では保存値（新しい列は既定値で補完済み）を state に持ち、描画時に選択中の車両の方式で連鎖計算します。
  追加・更新・削除で隣の記録の燃費が変わっても、車両の方式を切り替えても即座に反映されます（[10 章](#10-給油の連鎖計算fill-chain)）。
- `addRecord` / `updateRecord` / `addRecords` は `pickRecordColumns` で既知の列だけを保存し、新しい列を検証します
  （`odometer` は 0 以上の有限数、`fuel_type` は 4 値、`memo` は 200 文字まで、`is_full` / `missed_previous` は真偽値のみ）。新しい列を省略した保存は DB の既定値になり、`0004` 適用前の DB でも成功します。
- ログイン中は `selectedVehicleId` が UUID になるまでクエリを発行しません。一覧を読む前にクラウドの初期化（`useVehicles` と共有。通常は完了済み）を待ちます。
- 保存先は `useDataStores()` が選ぶストアです（[2 章](#データアダプタ層libdata)）。読み込みの範囲は `recordScopeOf(selectedVehicleId, defaultVehicleId)`、追加・更新後の絞り込みは `matchesRecordScope` です。
- 車両削除などで記録が別経路から変わると、`fuel_records_changed` イベント（`lib/events.ts` の `notifyRecordsChanged()` が発火し、`useWindowEvent` で購読）で再読み込みします。
- `records` の並びは `sortRecordsByDateDesc`（日付の降順、同じ日付は id の降順。日付の無い・不正な記録は最後）です。
- 未ログイン時の `addRecord` / `updateRecord` / `deleteRecord` は、localStorage へ保存できなければ（容量超過など）
  「ブラウザの保存領域がいっぱいです。不要な記録を削除するかバックアップしてください。」の日本語エラーを投げます（`writeLocalJson`）。
- `addRecords(items, { onProgress })`（復元用）は、選択中の車両で絞らず、各記録の `vehicle_id` のまま一括追加して追加件数を返します。
  未ログインでは `restored-<時刻>-<連番>` の ID でローカルに追記します。ログイン中は 100 件ずつ挿入し、
  `vehicle_id` が UUID でない記録があれば挿入前に日本語エラーを投げます。途中で失敗したときは
  「N 件を追加したところで中断しました。」を先頭に付けたメッセージを投げます（追加済みの分は残る）。完了後に `fuel_records_changed` を発火します。
- `fetchAllRecords()` は全車両の記録を日付の降順で返します（`useCallback` で安定。バックアップ・全車両 CSV・重複判定用）。
  車両ごとにまとめて（未分類は `defaultVehicleId` の車両に入れて）それぞれの方式で連鎖計算を適用済みです（`applyFillChainByVehicle`）。
  ログイン中は 1,000 件ずつページングして全件を読みます。読み込み前や失敗時は日本語メッセージの `Error` を投げます。

### `useVehicleScope({ list? })`（`lib/useVehicleScope.ts`）

`useVehicles` と `useFuelRecords` を組み合わせ、画面が共通で使う「選択中の車両とその記録」をまとめて返します（/app・/history・/stats が使用）。
下の 2 つのフックはそのまま呼ぶので、データ更新の 2 経路と閲覧専用の扱いは変わりません。

戻り値: `vehicles`, `selectedVehicleId`, `setSelectedVehicleId`, `selectedVehicle`（一覧に無ければ `null`）, `distanceMode`, `defaultVehicleId`（`vehicles[0]?.id`）,
`records`, `loading`（`vehiclesLoading || recordsLoading`）, `vehiclesLoading`, `recordsLoading`, `error`（車両 → 記録の順に最初のエラー）, `readOnly`, `outage`,
`scopeKey`（`${selectedVehicleId}:${distanceMode}`）, `vehicleActions`（`addVehicle` / `addVehicles` / `updateVehicle` / `deleteVehicle`）,
`recordActions`（`addRecord` / `addRecords` / `updateRecord` / `deleteRecord` / `fetchAllRecords` / `refresh`）。

- 記録は車両一覧の読み込み完了後に読み込み（`enabled: !vehiclesLoading`）、`vehicles` を渡して車両ごとの方式で連鎖計算します（上の呼び出し規約どおり）。
- フォームには `{ vehicle: selectedVehicle, records }` をそのまま渡します（`useRecordForm` の `reset`、`ScanReviewSheet` の `vehicle` / `records`）。
  `records` は年・月フィルタなどをかける前の一覧です。プレビューの計算はフォーム側（`previewInChain`）で行い、各画面で同じ実装を持たないこと。
- 車両または距離の入力方式が変わったら、開いているフォームを閉じます。画面側は `scopeKey` の前回値を state に持ち、レンダー中に比較して調整します。
- `list: false` は選択中の車両の一覧を読み込みません（`useFuelRecords` に `enabled: false`）。全件取得・一括追加などの操作だけ使う画面用で、
  このとき `recordsLoading` は `false`、`loading` は車両の読み込みだけを表します（未ログイン時はローカルの記録が読まれるので `records` が空とは限らない）。
- 純粋関数 `scopeKeyOf` / `composeScopeError` / `combineScopeLoading` も同じファイルから export しています（`tests/useVehicleScope.test.ts`）。

画面の共通部品は `components/AppShell.tsx` にあります: `AppShell`（ナビゲーション＝スマホの下部タブバー / PC のサイドバーと本文の器。
`components/AppNav.tsx`・`components/ScanActionMenu.tsx`。`app/(app)/layout.tsx` が描画する）、`AppPage`（各ページの最上位。`width="narrow"` で設定画面の 1 カラム幅）、`PageHeader`（見出しと右側の車両チップ。スマホではログインボタンも。
ログイン後の戻り先は `usePathname()`）、`HookErrorLine`（`error` の赤い行）、`ReadOnlyCaption`（「閲覧専用（クラウド接続待ち）」）。
車両の切り替えは `VehicleSelector`（チップ＋メニュー、最後の項目「車両を管理」）で、読み込み中スケルトンは `loading` プロップで表示します。
見た目の規則と部品は [design-system.md](./design-system.md)。

### `error` / `outage` / `readOnly`（両フック共通）

| 値 | 意味 |
|---|---|
| `error` | 障害以外の読み込みエラー（権限エラー、認証トークン欠落、移行失敗など）。画面に出せる日本語文字列 |
| `outage` | クラウド障害の種別（`"paused"` / `"unreachable"` / `null`）。全フックで共有 |
| `readOnly` | ログイン中かつ `outage != null`。このとき追加・更新・削除は日本語メッセージの `ReadOnlyError` を投げる。`useVehicleScope` の `readOnly` は `previewing`（Clerk の読み込み前のキャッシュ表示）の間も true |
| `previewing` | Clerk の読み込み前に、最後に同期した一覧（キャッシュ）を表示している（[2 章「最初の描画」](#2-データフロー)）。最新の一覧が届いたら false |

書き込みの失敗は `withOutageHandling`（`lib/data/withOutage.ts`）が `toUserFacingWriteError` で日本語メッセージの `DataError` に変換します。UI は `useToast()` で表示します。

### 画面に戻ったときの再取得（両フック共通。`lib/useReturnRefresh.ts`）

ログイン中で障害が無いとき、`useVehicles` と `useFuelRecords` は、しばらく離れていた画面に戻ると一覧を裏で読み直します（他の端末・タブで追加した記録や車両が、手動で再読み込みしなくても反映される）。未ログインでは何もしません。

- きっかけは `visibilitychange`（visible に戻った）で、`window` の `focus` を予備にします（iOS の PWA では visibilitychange が確実）。離れた時刻（hidden / blur の早いほう）はタブ内で共有し、戻ったときに 1 回だけ判定します。
- 判定は純粋関数 `shouldRefreshOnReturn`: 10 秒以上離れていた・そのフックの前回の再取得から 30 秒以上・オンライン（`navigator.onLine !== false`）のときだけ再取得します。同じ画面の 2 つのフックは、戻るたびにそれぞれ 1 回ずつ読み直します（GET が 2 本）。
- 再取得は通常の読み込みと同じ `loadVehicles` / `loadData` を新しい fetch id で呼ぶ「裏の読み込み」（`background: true`）です。初期化は強制せず（`force` なし）、`loading` を立てないのでスケルトンは出ません。成功したときだけ一覧を置き換え、失敗しても表示中の一覧とエラー表示はそのまま（console にだけ出す。障害ならストアが `outage` を記録し、以降は再試行の仕組みに任せる）。
- 読み込みが実行中なら再取得しません。裏の読み込みも `fetchCounter` で新しい読み込みに無効化され、`inFlightLoads` に数えるので、実行中に書き込みが完了すれば `reloadIfLoadInFlight` が（裏の読み込みだけが実行中なら裏のまま）読み直します。
- 障害中（`getOutage()` が null でない）は何もしません（`fuel_lens_retry` の再試行が読み直す）。

### `useRecordForm(initial?, context?)`（`lib/useRecordForm.ts`）

手動入力・最新記録の編集・履歴の編集・確認シートで共用するフォーム状態です。
`context` は `{ vehicle, records, odometerOptional? }`（`reset(record, context)` で差し替え）。`records` はその車両の記録（`useVehicleScope` の `records`）です。
戻り値: `draft`（文字列のまま保持）, `setField`, `reset`, `distanceMode`, `parsed`, `errors`, `isValid`, `hasCoreValue`, `metrics`,
`efficiencyNote`, `mergedRunCount`, `previousOdometer`, `previousOdometerStale`, `odometerRequired`, `odometerHint`, `pricePerUnitDisplay`, `toRecord()`。

- 全角数字・桁区切りカンマを正規化し、負数や数値でない入力はエラーにします。日付は必須です。
- 燃費・区間距離（オドメーターモード）・前回のオドメーターは、入力中の記録を `records` に差し込んだ連鎖計算の結果（`previewInChain`）をそのまま使います。
  フォームに連鎖の規則は持たないので、プレビューは保存後に読み取り時の連鎖計算が出す値と一致します（[10 章](#10-給油の連鎖計算fill-chain)）。単価は `calculateFuelMetrics`。
  オドメーターモード・部分給油・燃料種別・メモの入力と表示は [設計書](./design-fill-chain.md)の 4 章に従います。
- ドラフトの解析・検証・保存用オブジェクトの組み立て、重複判定の `findDuplicateRecord` などの純粋関数は `lib/recordDraft.ts` にあり、`lib/useRecordForm.ts` からも再エクスポートしています。

### `useRecordEditing({ scope, form, toast, confirm, updatedMessage?, onAdded? })`（`lib/useRecordEditing.ts`）

/app のヒーロー（最新記録）と /history の行で共用する、編集・手動入力フォームの開閉と保存です。`scope` は `useVehicleScope()` の戻り値をそのまま渡します。
戻り値: `editingRecordId`, `isEditing`, `isManualEntry`, `saving`, `startEditing(record)`（閲覧専用中は何もしない）, `startManualEntry()`（今日の日付の新規記録）, `cancel()`, `save()`, `addWithDuplicateCheck(record)`。

- `save()` は手動入力なら `addWithDuplicateCheck`（同じ日付・給油量・支払総額の記録があれば「重複して保存しますか？」を確認。キャンセルならフォームは開いたまま）、編集なら `updateRecord` です。
  成功の toast は追加が「給油記録を保存しました」、更新が `updatedMessage`（既定「給油記録を更新しました」、/history は「記録を更新しました」）。失敗は日本語メッセージの toast でフォームは開いたまま。
- `scopeKey`（車両・距離の入力方式）が変わったらフォームを閉じます（レンダー中の state 調整）。/history の移動・削除はページ側の処理です。

### メイン画面の構成（`/app`）

`app/(app)/app/page.tsx` は状態をフックから受け取り、`app/(app)/app/_components/` の部品に渡すだけです。

| 部品・フック | 役割 |
|---|---|
| `useVehicleScope` | 選択中の車両とその記録 |
| `useScanPipeline({ isSignedIn, toast, confirm, onTrialRemaining })`（`lib/scan/`） | スキャンの状態（`loading` / `loadingStep` / `preview` / `previewMeter` / `sharedPending` / `scanResult`（2 枚のときは `meterImage` も）、同期判定の `isScanning()`）と処理（`processImageFile(file, { confirmBeforeAnalyze })` / `processImagePair(receipt, meter \| null)`（レシートとメーターの 2 枚を 1 回の解析に送る。`meter` が null ならレシートだけを 1 枚の形で）/ `processSharedImage(token)` / `startSharedAnalysis` / `clearPreview` / `discardResult` / `abort`）。圧縮 → `requestAnalyze` → 確認シート。HTTP エラーの文言は `lib/analyze.ts` の `analyzeErrorMessage(status, body, { isSignedIn, retryAfter })`（401 は未ログイン / ログイン中で文言を分ける、422、429 は Retry-After の秒数、504、それ以外は requestId 付き）。アンマウント時は解析リクエストを中断する |
| `useBatchScan({ isSignedIn, toast, confirm, onTrialRemaining })`（`lib/scan/`） | 写真の一括読み取り（3 枚以上、または 2 枚で一括を選んだとき）の状態（`active` / `state` / `currentItem` / `runId`、同期判定の `isActive()`）と操作（`start(images)` / `markSaved` / `skip` / `requestAbort`）。お試しの残り回数（`X-Trial-Remaining`）は 1 枚ごとに `onTrialRemaining` へ渡す。[写真の一括読み取り](#写真の一括読み取り旧レシート) |
| `useImageDropPaste({ onImage, onImages, isBusy, toast })`（`lib/scan/`） | ドロップ先に付ける `dropZoneProps` と `isDragging`、window 全体のペースト（入力欄にフォーカスがあるときは無視）。2 つ以上のファイルは `onImages` に渡す（ホームの `processFiles` が、ちょうど 2 枚の画像なら読み取り方を選ぶダイアログ `TwoImageChoiceDialog`、3 枚以上は一括読み取りに振り分ける）。1 つなら `onImage`。最新のハンドラは `useEffectEvent` で参照する |
| `useRecordEditing` | 手動入力・最新記録の編集。確認シートの保存も `addWithDuplicateCheck` を使う |
| `RegisterScanActions`（`components/ScanActions.tsx`） | 撮影・アルバム・2 枚で撮る（`openPair`）・手動入力の処理と可否（`canScan` / `canManual` / `disabledReason`。`scanMenuAvailabilityOf`）をスキャンメニューに登録する（マウント中だけ）。メニューは項目のクリックの中でこれを直接呼ぶ |
| `ShortcutActionHandler`（`useShortcutActions`） | `?action=scan` / `album` / `pair` / `manual` / `shared` / `share-unavailable` を `action` が付くたびに 1 回だけ処理し、`router.replace("/app")` でクエリごと消す（他の画面のスキャンメニュー・PWA ショートカット・共有・燃費計算ページから来たとき。`album` は capture なしのファイル選択。`pair` は `TwoPhotoScanSheet` を開く（ファイル選択はシートのボタンで開くので案内は出さない）。`manual` に `distance` / `amount` / `cost` が付いていれば、検証した値を手動入力に入れて開く。[燃費計算ページ](#燃費計算ページcalc)）。撮影・アルバム・手動入力は判定できる（マウント済み・読み込み完了）まで待ち、そのとき解析中・確認中・閲覧専用なら**実行せずに取り下げ**、理由を toast で伝える（例「読み取り中のため撮影を開始できません」「閲覧専用のため手動入力はできません」。後から勝手に開かない）。共有画像は条件がそろうまで待つ。判定は `shortcutReadinessOf` / `resolveShortcutAction`。`useSearchParams` を使うので `<Suspense>` の内側に置き、/app の静的プリレンダーを保つ |
| `ScanReadyPrompt` | `?action=scan` / `album` で来たときにヘッダーの下（全幅）に出す案内「撮影の準備ができました」（撮影する / アルバムから選ぶ / 閉じる）。遷移後はタップの扱いが切れてファイル選択が開かないことがあるため、ボタンのタップの中で開き直せるようにする。画像を選んだ・スキャンが始まった・閉じたら消す |
| `LatestRecordCard` / `EfficiencyGauge` | ヒーローカード。直前に保存した記録（なければ最新）の燃費を半円メーターで表示し、平均の目盛り・前回比と平均のチップを添える（見出しは「前回の燃費」、スキャンで保存した直後は「スキャンした記録」）。**最新の記録（`records[0]`）の燃費が無く（部分給油・記録漏れなど）、かつこの画面で保存した直後の記録でないときだけ**、燃費の出ている最も新しい記録をメーターに出し、最新の記録は注記で知らせる（`heroDisplayOf`。保存した直後の記録はスキャン・手動入力とも差し替えない）。「編集」を押すとその場で入力フォームのカード（`RecordFormCard`）に切り替わる。燃費が無い記録（部分給油など）は数値の代わりに理由（`efficiencyNullReason`）を出す。モデルは `lib/home/hero.ts`（前回比・平均は `summarize`、目盛りは `lib/home/gauge.ts` の `gaugeScaleOf`。元にするのは直近 10 回の燃費から外れ値（四分位範囲の 1.5 倍の外）を除いた値 `gaugeBasisOf` で、表示中の値と平均は必ず含める） |
| `ManualEntryCard` | 手動入力のカード（見出し「手動で記録を追加」。`RecordFormCard` を共用） |
| `WelcomeCard` | 記録が 1 件も無いときのヒーロー（「最初の給油を記録しましょう」。オドメーターモードでは「燃費は2回目の給油から表示されます。」も添える） |
| `AddToHomeScreenCard`（`lib/useAddToHomeScreen.ts`） | スマホのブラウザ（standalone 表示・PC・アプリ内ブラウザ以外。記録の有無は問わない）で一度だけ出す。記録があるときはヒーローの下、無いときは空状態の記録の入口の下（見出しは「次の給油で使えるように、ホーム画面に追加しておきましょう」。`a2hsHeadingOf`）。「ホーム画面に追加」の案内。Android で `beforeinstallprompt` を捕まえていればボタンで `prompt()`、無ければ（iOS は常に）手順の文。「あとで」/「閉じる」/ `appinstalled` で `fuel_lens_a2hs_dismissed`（localStorage）に保存して以後出さない。判定は `lib/addToHomeScreen.ts`（純粋関数） |
| `MonthSummarySection` | 「今月」（見出しは「10月」など）のグループリスト: 給油代・給油量（回数）・単価（前回比）。見出しの右に「今月の燃費をシェア」（`ShareCardButton`。[シェアカード](#シェアカード今月の燃費をシェア)。ログイン中のキャッシュ表示 `previewing` の間は押せない）。集計は `lib/home/month.ts` の `monthSummaryOf`（ローカル暦）。月は描画時の日付から求め（`useCurrentMonthKey`）、`visibilitychange` / `focus` で読み直すので、開いたまま月をまたいだ PWA でも切り替わる。読み込み完了後にだけ描画するのでハイドレーションには関わらない |
| `RecentRecordsSection` | 「最近の記録」の 3 件（店舗名・日付・燃料種別・支払総額、右に燃費）。行は `/history#record-<id>` へ、「すべて見る」は `/history` へ。行は `lib/home/recent.ts` の `recentRowOf` |
| `ScanEntryList` | 記録の入口（撮影する / アルバムから選ぶ / レシートとメーターを別々に撮る / 手動で入力）のグループリスト。記録が無いときは左カラム、あるときは PC の右カラムだけに出す（スマホはタブバーのスキャンボタンから）。未ログインでは `scanAccessOf`（お試しが無効・使い切った）に従って撮影・アルバム・2 枚で撮るを無効にして案内を出す |
| `DropZoneRow` | PC だけに出す細いドロップ先の案内（押すとアルバム）。ドロップ・貼り付け自体はページ全体で受け付ける |
| `ScanPanel` | 解析中・プレビュー中（次を撮る / 手動で入力。共有で受け取った画像は読み取るも。手動で入力は読み取りに失敗したあとの逃げ道を兼ねる）の状態カードと、非表示のファイル入力（カメラ / アルバム）。何もなければ入力だけ。撮影・アルバムは `ref` の `openCamera()` / `openAlbum()` で開く。2 枚で読み取るときはレシートとメーターのサムネイルを並べる。アルバムは複数選択でき、2 枚以上は `onSelectFiles`（1 枚は従来どおり `onSelectFile`） |
| `TwoPhotoScanSheet` | レシートとメーターを別々に撮るシート（1. レシート → 2. メーター。それぞれ撮影 / アルバム、撮り直し・選び直し、入れ替え、メーターを外す、「2枚を読み取る」/「メーターなしで読み取る」/「キャンセル」。ボタンは 44px 以上）。次に選ぶ段階を強調して `aria-current="step"` を付け、選んだら次の段階のボタンへフォーカスを移す。サムネイルは選んだファイルを data URL で読む。圧縮と送信は `processImagePair` |
| `TwoImageChoiceDialog` | ちょうど 2 枚の写真（アルバムの複数選択・ドロップ・貼り付け）を選んだときに「2枚の写真をどう読み取りますか？」と聞く小さなダイアログ（`Modal`）。「レシートとメーターの組として読む」は `TwoPhotoScanSheet` を 1 枚目 = レシート、2 枚目 = メーターで開き、「2件の給油として一括で読む」は一括読み取りを始める。「キャンセル」・Escape・背景クリックでは何もしない |
| `BatchScanCard` | 写真の一括読み取りの状態カード（「3 / 12 枚目」・段階・回数制限の残り秒数・この写真をスキップ / 残りを中止）。確認シートを開いていない間に見える |
| `RecordCardSkeleton` | 読み込み中のスケルトン（左カラム。右カラムは `RecentRecordsSkeleton`） |

レイアウトは、スマホが 1 カラム（ヒーロー → 今月 → 最近の記録）、PC（lg 以上）が 2 カラム（左: ヒーローと今月 / 右: 最近の記録・記録の入口・ドロップ先）です。記録が無いときは左にヒーローの代わりに `WelcomeCard`、その下に `ScanEntryList` を出します。

部品のテストは `tests/components/ScanPanel.test.tsx` / `LatestRecordCard.test.tsx` / `HomePage.test.tsx`（`?action=` の案内・取り下げ、手動入力の破棄確認）/ `ScanActions.test.tsx`（メニューからの直接呼び出し）/ `TwoPhotoScanSheet.test.tsx`（2 枚の選択・入れ替え・メーターなし）/ `HomeTwoPhotoScan.test.tsx`（メニュー・`?action=pair`・2 枚のドロップで読み取り方を選んでから 1 回の解析と確認シートまで）/ `BatchScan.test.tsx`（一括読み取りの状態カード・確認シート・ホームでの流れ、お試しの残り回数での切り詰め）/ `homeMonth.test.tsx` / `ShareCard.test.tsx`（シェアのモーダルの操作）、純粋関数は `tests/home/*.test.ts`（`gauge` / `month` / `heroRecent`）/ `tests/analyze.test.ts` / `scanShortcuts.test.ts` / `scanClient.test.ts`（`requestAnalyze` を fetch のモックで検証）/ `scanBatch.test.ts` / `scanBatchController.test.ts`（キューとペース配分をフェイクタイマーで検証）です。

### 写真の一括読み取り（旧レシート）

溜まったレシートの写真をまとめて選び、1 枚ずつ確認して登録します。アルバム（複数選択）・ドロップ・ペーストで **3 枚以上**選ばれたとき、またはちょうど 2 枚で「2件の給油として一括で読む」を選んだときに一括読み取りになり、1 枚なら従来の流れのままです（2 枚のときは `TwoImageChoiceDialog` で「レシートとメーターの組として読む」も選べる）。

- **始める前の確認**（`app/(app)/app/page.tsx` の `processFiles`）: 画像以外は除いて件数を toast。上限は 20 枚（`MAX_BATCH_IMAGES`。超えた分は「一度に読み取れるのは 20 枚までです…」と伝えて最初の 20 枚だけ）。
  未ログインは AI がログイン必須なので**解析を呼ばずに**案内（`BATCH_SIGNED_OUT_MESSAGE`）、閲覧専用（障害中）・読み込み中（`previewing` を含む）・読み取り中・確認シートの表示中は始めずに理由を toast で伝えます。
- **キュー**（`lib/scan/batchController.ts` の `createBatchController`。React に依存しない）: 選んだ順に「圧縮（`compressToDataUrl`）→ 解析（`requestAnalyze`）」を 1 枚ずつ行います。
  確認中の写真の**次の 1 枚までだけ**先に読み取ります（確認している間に次の解析を進める。先読みは 1 枚なので、中止しても無駄になるリクエストは最大 1 回）。
- **回数制限**: サーバーは 1 ユーザー 1 分 5 回（[api-analyze.md](./api-analyze.md)）。クライアントは `createRequestPacer` で直近 62 秒に 5 回までに抑え、超えそうなら送る前に待ちます。
  それでも 429 が返ったら（直前の 1 枚スキャン・別タブ・Gemini の利用枠）、`Retry-After`（秒数 / HTTP 日付。無ければ 30 秒、上限 120 秒。`parseRetryAfterMs`）だけ待って**自動で再試行**し、次の写真もその時刻までは送りません。
  待っている間は状態カードに「読み取りの回数制限のため、あと N 秒待っています」を 1 秒ごとに出します（読み上げは秒数を含めず、写真・段階が変わったときだけ）。1 枚で 429 が 5 回続いたらその写真は「読み取れなかった」扱いにします。
- **確認シート**（`ScanReviewSheet` の `batch`）: 進み具合「3 / 12 枚目」とバー（ダイアログ名にも含め、シートが開くたびに読み上げる）、「保存して次へ」（最後は「保存して終了」）/「この写真をスキップ」（Escape も同じ。背景のクリックでは閉じない）/「残りを中止」。
  - 古いレシートなので、**日付が読めなければ今日を入れず空のまま**「要確認」にし、入力するまで保存できません（通常の 1 枚スキャンは従来どおり今日を入れる）。
  - 距離（トリップモードの区間距離 / オドメーターモードのオドメーター）が読めない写真（レシートだけの写真）は、入力を促す案内を出します。検証は通常のスキャンと同じで、未入力でも保存できます（トリップモードは燃費なし、オドメーターモードは持ち越し行）。
  - 入力中の日付・支払総額（給油量は両方にあるときだけ比べる）が選択中の車両の記録と一致すれば「同じ日付・金額の記録がすでにあります」を出します（`findPossibleDuplicate`。保存の前の注意）。スキップするか、そのまま保存できます。
  - 読み取れなかった写真（422・タイムアウト・通信エラー・圧縮の失敗）は空の結果でシートを開き、理由と拡大できる写真を出して手入力かスキップを選べます。
  - 保存は 1 枚スキャンと同じ `useRecordEditing().addWithDuplicateCheck`（日付・給油量・金額が完全一致なら確認ダイアログ）→ `addRecord`。古い記録を後から足しても、連鎖計算は読み取り時に日付順へ並べて適用するので正しく計算されます（`tests/fillChain.test.ts`）。
- **中止・終了**: 「残りを中止」は `useToast().confirm` で確認してから、進行中のリクエストと待ちを止めます。401（セッション切れ・お試しの使い切り）は残りを中止して案内します。アンマウント時も中断します。
  終わったら（中止を含む）結果を toast で伝えます（「12 枚中 9 件を保存、3 件をスキップしました」/「…残りの 8 枚は中止しました」。`batchSummaryMessage`）。
- 一括読み取りの最中は、1 枚スキャンと同じく撮影・アルバム・手動入力・ドロップを受け付けません（`shortcutReadinessOf` の `scanning`）。キューはメモリ上だけにあり、再読み込みすると消えます（保存済みの記録は残る）。

### シェアカード（「今月の燃費をシェア」）

利用者が今月の燃費の画像を X / LINE などに投稿し、アプリへのリンクで新しい利用者を呼ぶための機能です。ホームの「今月」の見出しの右と、統計のヒーロー（平均燃費）の右上に `ShareCardButton`（`components/share/`）を置きます。ログインの有無に関係なく、表示中の車両の記録（連鎖計算済み）だけで動き、**画像はブラウザの `<canvas>` で作ってサーバーには何も送りません**（保存もしない）。

- **モデル**（`lib/share/card.ts` の `shareCardModelOf(records, today, vehicleName)`。純粋関数）: 期間は今月（ローカル暦。`lib/home/month.ts` と同じ境界）。燃費は統計の平均燃費と同じ Σ区間距離 ÷ Σ給油量（`summarize`。満タン給油で閉じた run 単位なので、部分給油は次の満タン給油に合算され、単独では数えない）。今月に燃費の出た満タン給油が無ければ直近 30 日（今日を含む）に切り替え（見出し「直近30日」、ボタンは「直近30日の燃費をシェア」）、そこにも無ければ `null` でボタンを出しません。補足は期間内の全記録の給油回数・走行距離（Σ区間距離、整数）・給油代（分かる記録の合計。無ければ省く）。ゲージの目盛りはヒーローと同じ `gaugeScaleOf`。統計ページでも期間フィルタに関係なく今月（または直近 30 日）です。
- **画像**（`lib/share/drawCard.ts`）: 1200×630 の PNG。D デザインの地の色にロゴとワードマーク、「2026年10月の燃費」と車両名、補足の数値、右のパネルに半円ゲージと燃費（小数第 2 位）、右下に `fuel-lens.gadelog.com`。日本語は `--font-sans`（端末のフォント）、数字は `--font-jetbrains-mono` を CSS 変数から読み、`document.fonts.load` で JetBrains Mono の読み込みを待ってから描きます（3 秒で打ち切り）。色はトークンの値を複製しています（canvas にはクラスが効かないため）。
- **モーダル**（`ShareCardModal`。`components/Modal.tsx`）: 開いたときに画像を作ってプレビューし、
  - 「共有する」: `navigator.canShare({ files })` が true の端末（主にスマホ）だけ。`navigator.share({ files: [png], text, url })`。文言は「今月の燃費は 62.54 km/L でした #燃費記録 #FuelLens」、URL は `https://fuel-lens.gadelog.com/?utm_source=share&utm_medium=card`。キャンセル（`AbortError`）は何も表示しません。
  - 「X に投稿」: `https://twitter.com/intent/tweet?text=…&url=…` を新しいタブで開きます（投稿画面に画像は添付できないので文言と URL だけ。共有できない端末では「保存した画像を投稿に添えてください」と案内）。
  - 「画像を保存」: `<a download>`（`fuellens-2026-10.png`、直近 30 日は `fuellens-<今日>.png`）。オブジェクト URL は保存の 1 秒後・モーダルを閉じたときに解放します。
  - 結果は `useToast` で知らせます（「共有しました」「画像を保存しました」、失敗は日本語のエラー。英語の生エラーは console だけ）。
- **計測**: Vercel Web Analytics の `beforeSend`（`components/WebAnalytics.tsx` → `lib/analytics/scrubUrl.ts`）はクエリのうち `utm_source` / `utm_medium` / `utm_campaign` / `utm_content` / `utm_term` だけを残すので、シェアからの訪問は `utm_source=share` / `utm_medium=card` と参照元（`t.co` / LINE など）で見えます。共有シートや X のアプリが URL を短縮・書き換えた場合は参照元だけが手がかりです。
- テストは `tests/share/card.test.ts`（モデル: 満タン給油の月、部分給油の合算、部分給油だけ → 非表示、直近 30 日への切り替え、書式）/ `tests/share/drawCard.test.ts`（モックの 2D コンテキストに描く文字）/ `tests/components/ShareCard.test.tsx`（`navigator.share` / `canShare` と `toBlob` をモックしたモーダルの操作）。

### 履歴画面の構成（`/history`）

`app/(app)/history/page.tsx` が状態（年・月・並び順・開いている行・処理中の記録）を持ち、`app/(app)/history/_components/` の部品に渡します。

| 部品・モジュール | 役割 |
|---|---|
| `HistoryToolbar` | 年・月・並び順のチップメニュー（`Menu`）と件数、右端に CSV の書き出し（`IconButton`）。記録が無いときは絞り込みを無効にする |
| `RecordRow`（と `RecordColumnsHeader`） | 一覧の 1 行。左に日と曜日、中に店舗名と「燃料種別・給油量・区間」、右に燃費と支払総額。押すとその場で開く（`aria-expanded`）。PC（lg 以上）は給油量・区間・単価を右側の列に並べる。行の `id` は `record-<id>`。部分給油・記録漏れ・燃料種別のバッジは `components/RecordBadges.tsx` |
| `RecordDetail` | 開いた行の明細（日付・スタンド・数値・オドメーター・メモ）と操作（編集 / 別の車両へ移動 / 削除） |
| `lib/history/recordList.ts` | 年・月の絞り込み（`filterByYearMonth`）、並べ替え（`sortRecords`。給油日 / 登録の新しい順）、数値の書式、行の DOM id（`recordElementId`）と URL ハッシュの解析（`recordIdFromHash`） |
| `lib/history/groupByMonth.ts` | 給油日順の一覧を月ごとにまとめる（`groupByMonth`。見出しは「2026年9月」、年を 1 つに絞ると「9月」。右に「n回・¥合計」）。登録順は月が前後するので、まとめずに 1 つの一覧にする |

- 一覧は `GroupedList` ではなく同じ見た目の `<ul>` で描画します（`GroupedList` は `overflow-hidden` で、行の中のメニューが切れるため）。
- 編集は `useRecordEditing` で、開いた行の中に `EditFuelRecordForm` を出します。編集中の行は見出しを押しても畳みません。
- 車両を切り替えると、開いている行を閉じ、年・月の絞り込みも解除します（距離の入力方式の切り替えでは解除しない）。
- **ディープリンク**: `/history#record-<id>`（ホームの「最近の記録」から）を開くと、読み込み後に 1 回、その行を開いて画面の中央へスクロールし、見出しボタンにフォーカスします（`hashchange` にも反応）。一覧に無い id は何もしません。

### ナビゲーションとスキャンメニュー

アプリ画面（/app・/history・/stats・/settings）の枠 `AppShell`（`components/AppShell.tsx`）は `app/(app)/layout.tsx` が 1 回だけ描画し、各ページ（と `loading.tsx`）はその `<main>` の中に入ります。
ページの最上位は `AppPage`（本文の幅。設定画面は `width="narrow"`）です。ランディング（/）では使いません。

- ナビ項目は `APP_NAV_ITEMS`（ホーム / 履歴 / 統計 / 設定。`components/AppNav.tsx`）。スマホ（lg 未満）は下部のタブバー（`AppTabBar`。中央にスキャンボタン）、PC（lg 以上）は左のサイドバー（`AppSidebar`。ロゴ・4 項目・「スキャンして記録」・ログイン / ユーザーボタン）。`PageHeader` はスマホではログイン / ユーザーボタンも右端に出します。
- スキャンボタンは `ScanActionMenu`（`components/ScanActionMenu.tsx`）を開きます。項目は「撮影する」/「アルバムから選ぶ」/「レシートとメーターを別々に撮る」/「手動で入力」。スマホはボトムシート、PC はボタン直下のポップオーバー（`ScanMenuAnchor` で位置を渡す）。メニューの開閉は `AppShell` の state です（画面を切り替えても枠は作り直さない）。
- 未ログインの撮影・アルバム・2 枚で撮る（とドロップ・貼り付けの案内）は `lib/trial.ts` の `scanAccessOf` で決めます（スキャンメニュー・ホームの記録の入口・`DropZoneRow` で共通）。
  - お試しが無効（`TRIAL_COOKIE_SECRET` 未設定）: 撮影・アルバムを無効にし、「AIスキャンはログイン後に使えます。手動入力はログインなしでも使えます。」と案内します（従来どおり）。
  - お試しが残っている: 撮影・アルバムを使え、「お試しであと N 回読み取れます。ログインすると続けて使えます。」と添えます。
  - 使い切った（または `/api/analyze` が 401 `TRIAL_EXHAUSTED` を返した）: 撮影・アルバムを無効にし、「お試しの読み取りは3回までです。ログインすると続けて使えます。手動入力はログインなしでも使えます。」と案内します。
    ホームの上にはログインの案内（`app/(app)/app/_components/TrialLoginPrompt.tsx`。Clerk の `SignInButton` のモーダル、確認シートを開いている間は出さない、「閉じる」で消せる）も出し、
    ログインするとクラウドに保存されること、このブラウザの記録はログイン時に自動でアカウントへ移されること（`migrateLocalData`）を伝えます。
  - 閲覧専用・キャッシュの先行表示・障害時の扱いはログイン中だけのもので、お試しには関係しません。
- **/app を表示中**は、ホームが `RegisterScanActions`（`components/ScanActions.tsx`。`AppShell` が `ScanActionsProvider` でタブバー・メニューとページの両方を包む）で登録した `openCamera` / `openAlbum` / `openPair` / `openManual` を、メニューの項目のクリックハンドラの中で同期的に呼びます（ファイル入力の `click()` はユーザーのタップの中でないとブラウザに黙って無視されるため）。解析中・確認中・読み込み中・閲覧専用は `canScan` / `canManual` に従って項目を無効にし、理由を 1 行添えます。「手動で入力」は、手動入力・編集のフォームを開いていれば「入力中の内容を破棄して新しく入力しますか？」を確認してから開きます。
- **他の画面**では、項目は `/app?action=scan|album|pair|manual` への遷移です。/app の `ShortcutActionHandler`（`useShortcutActions`）が処理し、撮影・アルバムは開くのを試したうえで「撮影の準備ができました」の案内（`ScanReadyPrompt`）を出します。始められない状態なら取り下げて toast で理由を伝えます。
- `aria-current="page"` で現在の項目を示し、現在の画面の判定は `isNavItemActive`（パスの前方一致）です。
  項目をタップしたら、遷移の完了を待たずにその項目を選択中にします（`useOptimisticNavPath`。Link の `onNavigate` で記録し、`pathname` が変わったら捨てる）。

#### 画面の切り替え（タブのタップ）

4 画面はサーバーで `auth()` を読む動的なページなので、何もしなければタブのタップのたびにサーバーへ往復し、応答（とページの JavaScript）が届くまで前の画面のままになります。次の 4 つで、タップの直後に反応させます。

- **枠を保つ**: `AppShell` はレイアウトにあるので、タブを切り替えても作り直しません（切り替わるのは `<main>` の中だけ）。本文の器（`[data-app-scroll]`）は `pathname` が変わったら先頭に戻します（ハッシュ付きは各画面）。
- **楽観的な選択表示**: 上の `useOptimisticNavPath`。タップした項目がすぐに選択中になります。
- **`loading.tsx` と先読み**: 各画面（`app/(app)/{app,history,stats,settings}/loading.tsx`）に見出し（`PageHeader`）とスケルトン（各画面のスケルトン部品を共用）を置きます。
  ナビの 4 項目は `prefetch={true}`（`components/AppNav.tsx` の `NAV_PREFETCH`）で画面全体（ページの JavaScript を含む）を先読みし、`staleTimes.static`（5 分）の間使い回します。
  ページはクライアントコンポーネントで、サーバーの描画結果にユーザーのデータは含まれません（データはブラウザがストアから読む）。先読みが間に合わなかったときは `loading.tsx` が先に出ます。
- **クライアントのルーターキャッシュ**: `next.config.ts` の `experimental.staleTimes.dynamic: 30` で、30 秒以内に戻った画面はサーバーへ往復せずに表示します。
  ログイン状態（ユーザー）が変わったら `components/UserSync.tsx` が `router.refresh()` でキャッシュを捨てます（Clerk の Next.js 連携もサインイン時にキャッシュを無効化する）。
- **データ**: 画面を開くたびにフックは作り直されますが、ログイン中は最後に同期した一覧（キャッシュ）を先に表示して裏で読み直します（[2 章「最初の描画」](#2-データフロー)）。未ログインは localStorage なのですぐに読めます。

### 燃費計算ページ（`/calc`）

`app/calc/page.tsx` はログイン不要の公開ページ（「満タン法 燃費計算」などの検索からの入口）で、`AppShell` は使わず、規約ページと同じヘッダー（`components/LegalPage.tsx` の `PublicPageHeader`）で包みます。
計算機 `app/calc/_components/FuelCalculator.tsx`（クライアント）は走行距離（区間距離）・給油量・任意の支払総額から燃費・単価・1km あたりの燃料費を出し、入力は state にだけ持って保存しません。
検証と計算は `lib/calcPage.ts` の `computeCalc`（数値の読み取りは `parsePositiveField`（`parseDraftNumber` の上に欄名つきの文言と上限）、燃費と単価は `calculateFuelMetrics`、オドメーターらしい値の注意は `PLAUSIBILITY_LIMITS`）。
FAQ（`CALC_FAQS`）はページと構造化データで共有し、`buildCalcJsonLd`（`WebApplication` + `FAQPage`、固定文言のみ・`<` をエスケープ）を `<script type="application/ld+json">` で出します。
説明の下の CTA から `/app` へ誘導し、ランディングのフッターと機能紹介からリンクしています。

**この内容で FuelLens に記録する**: 走行距離と給油量が正しく入り、どの欄にもエラーが無いとき、結果の下にリンクを出します（`calcRecordHref`）。
リンク先は `/app?action=manual&distance=<区間距離 km>&amount=<給油量 L>&cost=<支払総額 円>`（`cost` は 0 より大きいときだけ。値は読み取り済みの数値で、全角・桁区切りは正規化済み）。
ただの `<Link prefetch={false}>` なので、`/calc` はアプリのコード・Clerk・Supabase を読み込まず静的なままです。何も保存しません。

- /app 側は `useShortcutActions` が `?action=manual` を処理するときに `parseManualPrefill`（`lib/manualPrefill.ts`）で読みます。URL は信頼できない入力として `parseDraftNumber` で読み、0 以下・上限（`PREFILL_MAX`）超え・20 文字超・数値でない値はその欄だけ捨て、知らないキー（`date` / `memo` / `vehicle` など）は無視します。
- ホームは選択中の車両で手動入力を開き（`useRecordEditing.startManualEntry(initial)`。日付は今日）、toast で「日付と車両を確認して保存してください」と伝えます。保存は利用者が通常のフォームで行い、`RecordStore` を通ります（未ログインは localStorage、ログイン中はクラウド）。
- 走行距離は区間距離（トリップメーター）なので、記録の `total_distance`（区間距離）に入れます。選択中の車両が**オドメーターモード**なら区間距離は入れません（その方式のフォームに区間距離の欄は無く、区間はオドメーターの差分から連鎖計算で導出するため）。給油量・支払総額だけを入れ、オドメーターの入力を toast で案内します（`prefillToRecord` / `prefillAppliedMessage`）。
- 判定は通常の `?action=manual` と同じです（`resolveShortcutAction`）。読み込み中・キャッシュの先行表示中（`previewing`）は待ち、閲覧専用・解析中・確認中なら開かずに取り下げて理由を toast で伝えます（事前入力の値は使わない）。手動入力・編集のフォームを開いていれば破棄の確認をします。
- 処理後は `router.replace("/app")` でクエリごと消すので、再読み込みで開き直しません。アクセス解析（`scrubAnalyticsUrl` は utm_* だけ残す）と Sentry（クエリを落とす）には値が送られません。
- 車両を切り替えるとフォームは閉じます（`useRecordEditing` の既存の動作）。

テストは `tests/calcPage.test.ts`・`tests/manualPrefill.test.ts`・`tests/components/FuelCalculator.test.tsx`・`tests/components/useShortcutActions.test.tsx`・`tests/components/HomePage.test.tsx`。

### ガソリン代計算ページ（`/gas-cost`）

`app/gas-cost/page.tsx` は `/calc` と同じ作りの公開ページ（「ガソリン代 計算」「ガソリン代 割り勘」などの検索からの入口）です。
計算機 `app/gas-cost/_components/GasCostCalculator.tsx`（クライアント）は走行距離・燃費・ガソリン単価・片道 / 往復・任意の人数から、必要なガソリン量（距離 ÷ 燃費）・ガソリン代（ガソリン量 × 単価、1 円未満を四捨五入）・1km あたりのガソリン代（単価 ÷ 燃費）・割り勘の 1 人あたり（2 人以上のとき。ガソリン代 ÷ 人数を切り上げ）を出し、入力は保存しません。
検証と計算は `lib/gasCostPage.ts` の `computeGasCost`（数値の読み取りは `parseDraftNumber`、丸めは表示のときだけ）。単価が 50〜400 円/L の範囲外、燃費が 100 km/L 超のときは注意を出します（50cc スクーターがあるので `/calc` の 60 km/L は使わない）。計算機の燃費の欄からは `/calc` へ案内します。
「〇〇キロ走るといくら？」の検索に答えるため、距離別の目安表（`app/gas-cost/_components/DistanceCostTable.tsx`。行は 10〜1000 km、列は車種の実燃費の目安 `CAR_TYPE_EFFICIENCIES`（軽自動車 20 / 普通車 13 / ハイブリッド車 25 / ミニバン・ワンボックス 10 km/L。`/route-gas-cost` と共有）、単価は全国平均（`lib/nationalGasPrice.ts`）のレギュラー `EXAMPLE_PRICE` とハイオク `EXAMPLE_HIGH_OCTANE_PRICE` を切り替え。両方の表を静的に描画し、選んでいないほうを `hidden` にする。値は `distanceCostTable(price)`）を計算機の直後に置き、各行は `?km=` つきの `<a>`（`distanceLink`）で計算機へ飛びます。計算機はマウント後に `window.location.search` を `parseDistancePrefill`（1〜2000 の整数だけを受け付ける。`/route-gas-cost` の区間の行からも来る）で読んで距離を入れるので、ページは静的のままです。タイトル・説明文は `GAS_COST_PAGE_TITLE` / `GAS_COST_DESCRIPTION`。
ページ冒頭の一行回答（`quickAnswerText`。300 km を普通車・軽自動車で走ったときの金額）と説明文の金額は、目安表と同じ `exampleCost` で求めるので表と一致します。計算機の単価の欄の下に全国平均と調査日・出典を出し、ボタンでレギュラー / ハイオクの平均を単価に入れられます（初期値は空のまま）。計算結果の下には公開ツールページの PR（`ToolPagePromoCard`。金額まで計算できてから出す。出光でんきのリンクが入るまではインズウェブ自動車保険）を置きます。
FAQ（`GAS_COST_FAQS`）と構造化データ（`buildGasCostJsonLd`）は `/calc` と同じ形です。`/calc` の計算式の節・関連ページ、ランディングのフッターからリンクしています。テストは `tests/gasCostPage.test.ts` と `tests/components/GasCostCalculator.test.tsx`。

### ガソリン代の割り勘ページ（`/warikan`）

`app/warikan/page.tsx` は「ガソリン代 割り勘」の検索からの入口となる公開ページです（`/gas-cost` と同じ作り。ページは静的）。
計算機 `app/warikan/_components/WarikanCalculator.tsx`（クライアント）は、距離・片道 / 往復・燃費・単価・高速代など（任意）・人数（運転手を含めて 2〜99）・運転手の分（全員で均等 / 運転手は払わない）・端数（1 / 10 / 100 円単位の切り上げ）から、ガソリン代（`computeGasCost` と同じ丸め）・合計・1 人あたり・集まる額を出します。
計算と検証は `lib/warikanPage.ts` の `computeWarikan`。結果は同乗者に送る前提で、入力をすべて URL のクエリ（`km` / `trip` / `eff` / `price` / `toll` / `people` / `driver` / `round`）に載せます。入力を変えるたびに `history.replaceState` で URL を置き換え（履歴は増やさない。マウント時は触らないので `utm_*` は残る）、開いたときはマウント後に `parseWarikanQuery`（キーのホワイトリスト、半角数字だけ、範囲チェック。不正な値は無視）で読みます。クエリ付きで開かれたときは結果を入力欄より上に出し、「自分で計算し直す」で入力欄へ移ります。
共有は「共有する」（Web Share API。使えない環境では出さない）・「LINE で送る」（`lineShareUrl`）・「リンクをコピー」（`navigator.clipboard`。結果はボタン横に表示）で、文面は `buildWarikanShareText`。各操作で GA4 の `warikan_share` を送ります。URL のクエリは `scrubAnalyticsUrl` で GA・Vercel Analytics には送られません（ページビューもパスが変わったときだけ）。
OG / Twitter 画像は静的な 1 枚（`WARIKAN_OG`。クエリごとの画像は作らない）。FAQ は `WARIKAN_FAQS`、構造化データは `buildWarikanJsonLd`。`/gas-cost` の「割り勘」の説明はこのページへのリンクにしています。テストは `tests/warikanPage.test.ts` と `tests/components/WarikanCalculator.test.tsx`。

### 主要区間のガソリン代ページ（`/route-gas-cost`・`/route-gas-cost/[slug]`）

`app/route-gas-cost/page.tsx` は「東京 大阪 ガソリン代」「大阪から東京 車 ガソリン代」などの検索からの入口となる静的ページで、計算機はありません。
主要 45 区間（都市間 22 区間と、東京・名古屋・大阪・福岡から行楽地への 23 区間。`lib/routeGasCostPage.ts` の `ROUTES`。件数はタイトル・説明文・リンク文言で `ROUTES.length` から出す）について、普通車のガソリン代 + 高速代（ETC）の合計（`standardTotal`。往復は高速代 × 2）と、車種別の片道・往復のガソリン代（`routeCostTable`）を出します。燃費の目安は `/gas-cost` と共有する `CAR_TYPE_EFFICIENCIES`、単価は全国平均のレギュラー（`lib/nationalGasPrice.ts` の `NATIONAL_GAS_PRICE`。資源エネルギー庁の週次調査。毎週ワークフローが自動 PR で値と調査日をまとめて更新する）で、金額は `computeGasCost` と同じ丸めです。逆方向も同じ金額であることを本文・見出しで示し、逆方向で検索した人にも自分の区間だと分かるよう、区間ページの説明文は両方向を「AからB」の形（`routeFromTo`）で先頭に並べ、一覧の表の区間名は「東京⇔大阪」（`bidirectionalRouteName`）と書きます。
距離は NEXCO西日本「高速料金・ルート検索」で IC 間を検索した値（`sourceKm`）、高速代は同じ IC・同じ経路（距離が一致するもの）の平日昼間の ETC 料金（`toll.standard` / `toll.kei`。確認できなければ `null` にして合計を出さない）で、取得日は `ROUTE_DISTANCE_SOURCE`（後から足した区間は `retrieved` に距離・料金の取得日を持ち、区間ページの前提と一覧の出典に出す）、検索した IC コードは `ROUTES` のコメントにあります。表には 5 km 単位に丸めた距離（`displayKm`）を出します。区間を足すときはルート検索で確かめ、出典の値と IC・経路・料金を書きます。
区間ごとのページ `app/route-gas-cost/[slug]/page.tsx`（slug は `ROUTES` の `id`。`generateStaticParams` + `dynamicParams = false` で全区間を SSG）は `lib/routeDetailPage.ts` で、車種別の合計（軽自動車は軽自動車等の料金）、2〜4 人で割った 1 人あたり（`computeWarikan`、100 円単位で切り上げ）、`/warikan` への値入りリンク（`buildWarikanQuery`）と `/gas-cost?km=`・`/annual-gas-cost`、近くの区間（`neighborRoutes`。起点か終点の都市が同じ区間を優先）を出します。
ページ同士の本文がテンプレートでほぼ同じにならないよう（2026-11 に /route-gas-cost/tokyo-kyoto が「クロール済み - インデックス未登録」）、区間ごとの数字を図で見せます（合計の内訳と経路の図、「（区間名）の高速代が安い時間帯」のグラフ、車種別の積み上げ棒 `_components/CostBar.tsx`）。データは `RouteEntry` の `durationMin`（ルート検索の「所要時間（通常時間）」= 渋滞なしの目安、分）・`holidayToll`（土曜 10:20 出発の ETC 料金）・`nightToll`（平日 0:00 出発の ETC 料金）・`cashToll`（ETC を使わない通常料金）で、同じ IC・同じ経路（平日昼間の ETC 料金と距離が一致した経路）をルート検索で調べた値です。取得日と検索条件は `ROUTE_EXTRA_SOURCE` とそのコメントにあり（画面には出さない）、東京〜鹿児島だけ `departure: "6:00"`。確認できなかった項目は `null` にして段落・表・FAQ に出しません。
グラフは平日昼間・休日・深夜の片道の高速代（`routeTollComparison`）で、いちばん安い時間帯と差額を一文だけ添えます（`routeCheapestNote`）。FAQ は `routeFaqs`（ETC なしの通常料金とハイオク車のガソリン代。本文と同じ内容は書かない）で、構造化データの `FAQPage` にも同じ文を使います。
高速代の表の下に公開ツールページの PR（`ToolPagePromoCard`）を 1 回だけ置き、区間の種別（`RouteEntry.kind`。都市間 `intercity` 22 区間 / 行楽地 `resort` 23 区間）で `routePagePromo` が選びます（今はどちらも宿の予約サイト じゃらんnet `jalan-route`。文の行き先は `promoWithDestination` が入れる。`TOOL_PAGE_PROMOS` の `routeKinds`）。タイトルは区間名と普通車・片道の概数（`routePageTitle`。` | FuelLens` を除いて 32 字以内）。構造化データは `WebPage` + `BreadcrumbList`（`buildRouteDetailJsonLd`）、OG 画像は `routeDetailOg`。全区間を `app/sitemap.ts` に載せます。
一覧の FAQ は `ROUTE_GAS_COST_FAQS`、構造化データ（`WebPage` + `FAQPage`）は `buildRouteGasCostJsonLd`、OG 画像は `routeGasCostOg`。アプリへの誘導枠は `app/route-gas-cost/_components/RouteCta.tsx` で共有します。区間ページだけは車種別の表の直後にもアプリへの一文リンク（`ROUTE_INLINE_APP_LINK`、`data-ga-cta="route_inline"`）を置きます（検索から来た人は上の表で読み終えることが多く、ページ下の枠まで届きにくいため）。区間ページのタイトルは合計ではなく高速代とガソリン代を分けて出し（「〇〇 高速代」で検索した人にも金額が分かるように）、32 字を超える区間は「約」を削ります（`routePageTitle`）。見出し（H1）・OG 画像・構造化データの名前はタイトルと同じ語順の「〇〇の高速代とガソリン代」（高速代が未確認の区間は「〇〇の車のガソリン代」）にそろえます（`routeHeading`。見出しとタイトルの言い回しが違うと、Google が検索結果のタイトルを見出しで置き換えるため）。twitter:title もタイトルと同じにします。「何人で割ると1人いくら？」の下の割り勘の計算機へのリンクは、文言に「ガソリン代の割り勘計算」を入れたボタン型（`ROUTE_WARIKAN_LINK_TEXT`、`data-ga-cta="route_warikan"`）です。テストは `tests/routeGasCostPage.test.ts` と `tests/routeDetailPage.test.ts`。公開ページのタイトル（` | FuelLens` を除いて 32 字以内）と説明文（120 字以内・答えの数字が先頭 70 字）の長さは `tests/serpSnippet.test.ts` で全ページまとめて確かめます（モバイルの検索結果で切れないように）。

### 地図で選ぶ高速代とガソリン代のページ（`/drive-cost`）

`app/drive-cost/page.tsx` は、地図か地名で選んだ 2 地点の高速代（普通車・ETC）とガソリン代の合計を出す公開ページです。`driveCostKeys()`（`lib/server/driveCost/keys.ts`）が Google の鍵をそろえられないビルドでは 404 になり、ナビ（`publicToolLinks`）・サイトマップ・区間ページの `DriveCostLink` にも出ません（[operations.md 4-11](./operations.md#4-11-google-maps-platformdrive-cost)）。
`DriveMap` が地図を出し、押した場所の吹き出し「ここから」「ここまで」とピンのドラッグで地点を決めます。地名の欄（`PlaceField`）は候補から選ぶまで地点にしません（文字のまま経路を聞くと、「東京インターチェンジ」が杉並区と解釈されるなど別の場所になるため）。Google の経路は Google の地図の上にしか描けない（規約）ので、地図も Google を使います。
API は `/api/drive-cost/places`（候補）・`place`（候補の座標）・`point`（地図の地点の地名）・`route`（距離・時間・高速代・線）で、本体は `lib/server/driveCost/handler.ts`、回数の上限は `limits.ts`。地名・座標・IP はログにも GA4 にも出さず、Google から取った内容は保存しません。
高速代が取れないときは 0 円にせず「取得できませんでした」と出します。往復は行きの 2 倍です。燃費の初期値は、この端末の記録（未ログインなら localStorage、ログイン中なら同期済みのキャッシュ）から `lib/ownEfficiency.ts` が出した選択中の車両の平均で、無ければ普通車の目安です。NEXCO の料金検索は規約が他サイトへの無断転載を禁じているので、確認用のリンクだけを置きます。
テストは `tests/driveCost.test.ts` と `tests/components/DriveCostCalculator.test.tsx`。

### 年間ガソリン代ページ（`/annual-gas-cost`）

`app/annual-gas-cost/page.tsx` は `/gas-cost` と同じ作りの公開ページ（「ガソリン代 年間」「ガソリン代 月額」などの検索からの入口）です。
計算機 `app/annual-gas-cost/_components/AnnualGasCostCalculator.tsx`（クライアント）は、月または年の走行距離、または通勤（片道距離 × 通勤日数）と燃費・単価から、月額と年額のガソリン代を出します。入力は保存しません。
検証と計算は `lib/annualGasCostPage.ts` の `computeAnnualGasCost`、早見表は `buildMonthlyTable`。FAQ（`ANNUAL_GAS_COST_FAQS`）と構造化データ（`buildAnnualGasCostJsonLd`）は `/calc` と同じ形です。テストは `tests/annualGasCostPage.test.ts` と `tests/components/AnnualGasCostCalculator.test.tsx`。

### 燃費の単位換算ページ（`/fuel-convert`）

`app/fuel-convert/page.tsx` は km/L・L/100km・mpg（米・英）を相互に換算する公開ページです。計算機 `app/fuel-convert/_components/FuelConvertCalculator.tsx`（クライアント）は入力を保存しません。
換算は `lib/fuelConvertPage.ts`（`toKmPerL` / `fromKmPerL` / `convertFuelEconomy`、定数 `US_GALLON_L`・`UK_GALLON_L`・`MILE_KM`。km/L を基準にして換算）。早見表は `buildQuickTable`、FAQ は `FUEL_CONVERT_FAQS`、構造化データは `buildFuelConvertJsonLd`。テストは `tests/fuelConvertPage.test.ts` と `tests/components/FuelConvertCalculator.test.tsx`。

### 経費向けの入口（`/expense`）

`app/expense/page.tsx` は「ガソリン代 経費」の検索からの入口となる静的な説明ページで、計算機はありません。レシートの撮影で日付・店名・金額を記録し、CSV に書き出せることを案内し、ログイン導線と `/calc`・`/gas-cost` への関連リンクを置きます。CSV の節の下に公開ツールページの PR（`ToolPagePromoCard`。法人・個人事業主向けのガソリンカード）を置きます。
文面・FAQ・構造化データは `lib/expensePage.ts`（`expenseFaqs(trialEnabled)`、`buildExpenseJsonLd`。CSV の列は `lib/csv.ts` の `RECORDS_CSV_HEADERS` から組み立てる）。テストは `tests/expensePage.test.ts` と `tests/components/ExpensePage.test.tsx`。

### 燃費の記録ガイド（`/fuel-log`・`/fuel-log-excel`）

「燃費 記録 つけ方」「燃費 管理 エクセル」など、記録を続けたい人の検索からの入口となる静的な説明ページで、計算機はありません（1 回きりの計算は `/calc`）。
`app/fuel-log/page.tsx` は満タン法で給油ごとに残す 4 つの数字、給油の流れ、記入例を図と表で見せます（手順の図は `components/guide/StepFlow.tsx`）。例の燃費と単価は `calculateFuelMetrics`、6 回分の記入例（部分給油と記録し忘れを含む表と平均燃費）は `sampleLog` が `applyFillChain` に通して求めます。`/calc` の「正しく測るコツ」からも本文で 1 か所リンクします。
`app/fuel-log-excel/page.tsx` はエクセルの列と数式の例を、FuelLens の全車両 CSV の列名（`RECORDS_CSV_BASE_HEADERS`。任意の列は `RECORD_CSV_EXTRA_HEADERS`）で示し、CSV で保存して設定画面の「インポート」（`lib/importers/fuellensCsv.ts`。列名が違えば `genericCsv.ts` で列を選ぶ）から取り込む手順を案内します。同じ列で計算式を 100 行分入れたテンプレートを `app/fuel-log-excel/template.csv/route.ts` が静的に返します（`buildExcelTemplateCsv`。`noindex`）。Excel・Google スプレッドシートの操作は公式ヘルプで確認できたことだけを書き、出典の URL を `lib/fuelLogExcelPage.ts` のコメントに残しています。
文面・FAQ・構造化データ（`WebPage` + `FAQPage`）は `lib/fuelLogPage.ts`（`FUEL_LOG_FAQS`・`buildFuelLogJsonLd`）と `lib/fuelLogExcelPage.ts`（`sheetColumns`・`averageExample`・`FUEL_LOG_EXCEL_FAQS`・`buildFuelLogExcelJsonLd`）、OG 画像は `lib/og/fuelLogOg.ts`・`lib/og/fuelLogExcelOg.ts`。
`/app` への導線は `data-ga-cta` の `guide_top`（/fuel-log の冒頭）・`excel_import`（/fuel-log-excel の取り込み手順の設定画面へのリンク）・`excel_template`（テンプレートのダウンロード。`/app` へは行かない）・`cta_box` で区別します。
テストは `tests/fuelLogPages.test.ts`（ページのとおりに作った CSV を実際に取り込めることを含む）と `tests/components/FuelLogPages.test.tsx`。

### 公開ページの関連ナビ

公開ページ（`/calc`・`/gas-cost`・`/warikan`・`/route-gas-cost`・`/annual-gas-cost`・`/fuel-convert`・`/expense`）の「関連ページ」ナビとランディングのフッターは、`lib/publicNav.ts` の `PUBLIC_TOOL_LINKS` を共有します（各ページは `otherToolLinks(現在のパス)` で自分自身を除外）。ツールを増やすときはここと `app/sitemap.ts` に足します。
記録ガイド（`/fuel-log`・`/fuel-log-excel`）は別の `FUEL_LOG_GUIDE_LINKS`（`otherGuideLinks`）に置き、ガイド 2 枚・`/expense`・`/fuelio` のナビとランディングのフッターにだけ載せます（`/calc` と区間ページのナビには載せない）。JSON-LD は `</script>` で閉じられないよう、各ビルダーが `<` を `<` に置換します。

## 5. ローカル → クラウド移行

localStorage から Supabase へのコピーは、`lib/migrateLocalData.ts` の `migrateLocalData(supabase, userId)` だけが行います。
呼び出し元はクラウドの初期化 `bootstrapCloud`（`lib/data/cloudBootstrap.ts`）だけで、`useVehicles` と `useFuelRecords` はクラウドから一覧を読む前にこれを待ちます。
初期化を実行した呼び出し（実行中に合流した呼び出しを含む）の結果は、取得済みの車両一覧 `vehicles` を運びます（完了済みの結果の使い回しでは古い可能性があるので外す）。`useDataStores` が次の `vehicles.list()` に 1 回だけ使い回すので、起動直後に同じ GET が 2 回飛びません。

- **初期化は userId ごとにタブ内で 1 回**: `migrateLocalData` → `ensureDefaultVehicle` を実行し、実行中は同じ Promise を共有、完了後は結果を使い回します。
  ただし移行するローカルデータ（`fuel_lens_data` / `fuel_lens_vehicles` / 退避キー）が残っていれば（ログアウト中に記録した等）やり直します（`hasLocalDataToMigrate`）。
- 移行が障害（停止・接続不可）で失敗したら初期化ごと失敗し、フックは閲覧専用・キャッシュ表示になります（次の読み込みで再試行）。
  障害以外の失敗（RLS 違反など）は日本語のメッセージ（`migrationErrorMessage`）を両フックの `error` に出して読み込みを続け、30 秒間は同じ結果を返します（退避⇄復元を繰り返さない）。
  ただし障害バナーの「再試行」（`fuel_lens_retry`）による再読み込みは `bootstrapCloud(…, { force: true })` で、この 30 秒の使い回しを飛ばして移行をやり直します（実行中の初期化には合流）。
  認証トークンの欠落は移行のエラーとしては出さず、続く既定車両の確保の失敗（再ログインの案内）になります。
- 既定車両の確保の失敗は初期化の失敗として扱い、次の読み込みで最初からやり直します。

`migrateLocalData` 自体は次の仕組みで 1 回しか実行されません。

1. **クロスタブロック**（`lib/crossTabLock.ts` の `withCrossTabLock`）: Web Locks API が使えれば `fuel_lens_migration_<userId>` を exclusive で取得します
   （取得待ちは約 30 秒で打ち切り）。使えなければ localStorage のリース `fuel_lens_migration_lock_<userId>`
   （20 秒ごとに更新、約 2 分で失効）で代替します。取得できないときは `CrossTabLockError`（日本語メッセージ）を投げます。
2. **タブ内の共有**: 実行中の Promise を userId ごとに保持し、同時呼び出しには同じ Promise を返します。
3. **キーの移動**: 挿入前に `fuel_lens_data` / `fuel_lens_vehicles` を `<key>_migrating_<userId>` へ移し、元キーを削除します。
   前回クラッシュした残骸は、ロックを持っている間だけ取り込みます。
4. **既定車両**: `users` 行を確保（`ensureUserRow`）してから、クラウドに車両が無ければローカルの `default-car`
   （無ければローカルの先頭車両）の名前・種別で既定車両を作成します。
5. **ID の対応表**: ローカル車両を 1 台挿入するたびに localId → uuid の対応を
   `fuel_lens_migration_vehicle_map_<userId>` に保存し、再試行で車両を二重登録しないようにします。
6. **記録のチャンク挿入**: 記録は 100 件ずつ挿入し、挿入済みのチャンクを退避データから取り除きます。
   `vehicle_id` は対応表で変換し、`default-car`・不明な ID・未設定はクラウドの既定車両に割り当てます。
   `date` / `created_at` は Postgres が受け付ける値に正規化します。
   `0004` / `0005` の列（記録の `odometer` / `is_full` / `missed_previous` / `fuel_type` / `memo` / `source`、車両の `distance_mode` / `default_fuel_type`）は、ローカルに有効な値があるものだけを送ります（無ければ DB の既定値）。
7. **失敗時**: 退避データを元キーへマージして戻し、次回の読み込みで再試行します。
   障害以外の失敗では、データがブラウザに残っていることを `error` で利用者に伝えます。

既定車両の自動作成（`lib/data/cloudStore.ts` の `ensureDefaultVehicle`）も同じロックで直列化しています。`ensureUserRow` / `withStatus` も `cloudStore.ts` にあり、移行処理はそこから import します。

## 6. 障害時の動作

Supabase Free のプロジェクトが一時停止すると、API は HTTP 540 を返します
（停止の仕組みと予防策は [operations.md](./operations.md#3-supabase-の自動停止と-keepalive)）。
`lib/supabaseHealth.ts` が失敗を分類し、アプリ全体を閲覧専用に切り替えます。
クラウドのストアの呼び出しとクラウドの初期化は、すべて `withOutageHandling` / `runWithOutageHandling`（`lib/data/withOutage.ts`）を通り、
分類 → `setOutage` → 日本語の `DataError` への変換と、閲覧専用中の書き込みの拒否（`readOnlyError` と同じ文言）がここ 1 か所で行われます。

| 分類 | 条件（`classifySupabaseFailure`） |
|---|---|
| `paused` | ステータス 540、またはメッセージに `paused` を含む |
| `unreachable` | ステータス 0 または 500 以上、またはステータス不明のネットワーク例外 |
| `null`（障害ではない） | 上記以外（権限エラー・制約違反など）。各フックの `error` として扱う |

- 障害種別は sessionStorage（`fuel_lens_supabase_outage`）と window イベント `supabase_outage` で全コンポーネントに共有します。
- 正常に読み込めた一覧は `fuel_lens_cache_vehicles_<userId>` / `fuel_lens_cache_records_<userId>_<vehicleId>` に保存し、
  障害中はそれを閲覧専用で表示します（キーは `lib/supabaseHealth.ts` の `vehiclesCacheKey` / `recordsCacheKey`。`clearUserCaches` と同じ場所で定義）。
  書き込むのは `withCache`（`lib/data/withOutage.ts`）で、`list` の成功時に一覧を、成功した追加・更新・削除の後にその結果を反映した一覧を書きます。
  読み込みに失敗した（障害以外の失敗も含む）ときは、フックが `cached()` で最後に同期した一覧を表示します。
  書き込みの反映先は「最後に始まった `list` が成功した一覧」だけです。`list` を呼ぶたびに反映先を忘れ、その `list` が最新のまま成功したときだけキャッシュを書いて覚えます。
  そのため、(1) 失敗した `list` の後は、次に `list` が成功するまで書き込みを反映しません（最後に同期した一覧を残す）。
  (2) 古い `list` の応答は、後から始まった `list` や、その間の書き込みの結果を上書きしません。
  (3) 失敗が初期化（`bootstrap`）で起きた場合は `list` が呼ばれないので、前の `list` が成功していればその反映先が残り、その後の書き込みはキャッシュに反映されます。
  フックのアンマウント・ログアウト・ユーザー切り替えの後に届いた応答ではキャッシュを書きません。
- 閲覧専用中は `/history` / `/stats` / `/settings` に「閲覧専用（クラウド接続待ち）」と表示します（`useVehicles` と `useFuelRecords` の `readOnly` は同じ障害状態から決まる）。
- `SupabaseStatusBanner` はログイン中かつ障害中にだけ表示されます。
  「再試行」ボタンと、障害中のネットワーク復帰（`online`）・タブの再表示（自動分は 30 秒に 1 回まで）が
  `fuel_lens_retry` イベントを発火し、`useVehicles` / `useFuelRecords` が再読み込みします。
  読み込みに成功すると `clearOutage()` で障害を解除します。
- ログアウト・ユーザー切り替え時は、`syncCacheOwner` が前のユーザーのキャッシュと障害フラグを削除します。
- 認証トークンの欠落は障害として扱いません（閲覧専用にすると本当の原因が隠れるため）。
- テストは `tests/data/withOutage.test.ts`（540 / 0 → 障害とキャッシュ、閲覧専用ガード、42501 の文言）と `tests/supabaseHealth.test.ts` です。

## 7. 認証

- 認証は Clerk（`@clerk/nextjs`）です。`proxy.ts` の `clerkMiddleware()` は全ルートを公開のままにし、
  `/api/analyze` と `/api/account`（アカウント削除）はルートハンドラ内の `auth()` で未ログインを 401 にします。
  `/api/analyze` だけは、`TRIAL_COOKIE_SECRET` が設定されていれば未ログインでも署名付き Cookie（`fuel_lens_trial`）で端末ごとに 3 回まで、
  IP ごとに 1 分 5 回・1 日 10 回の上限つきで受け付けます（[api-analyze.md](./api-analyze.md#未ログインのお試し読み取り)）。
- Clerk の UI（ログイン・サインアップ・アカウント管理）は `app/(app)/layout.tsx`（アプリ画面）と `components/landing/ClerkHeaderAuth.tsx`（ランディングのログインボタン。読み込み完了後に遅延読み込み）の `<ClerkProvider localization>` で日本語化しています。公開ページ（`/calc`・`/gas-cost`・`/annual-gas-cost`・`/fuel-convert`・`/expense`・`/privacy`・`/terms`）は Clerk を読み込みません。`lib/clerkLocalization.ts` が `@clerk/localizations` の `jaJP`（サブパス `/ja-JP` から読み込み）に、メール確認コードの案内（迷惑メールフォルダの確認）を深くマージした設定です。
- Supabase へは、Clerk のトークンを supabase-js の `accessToken` として渡します。取得方法は公開環境変数
  `NEXT_PUBLIC_CLERK_SUPABASE_JWT_TEMPLATE` で切り替えます（`lib/supabaseClient.ts` の `fetchSupabaseToken`）。
  値あり（`supabase`）なら `getToken({ template })`（JWT テンプレート方式。Clerk 開発インスタンス = ローカル / Preview）、
  空なら `getToken()`（ネイティブ Third-Party Auth。Clerk 本番インスタンス）です。トークンには `role: "authenticated"` が必要で、
  RLS は `sub`（Clerk userId）と各行の `user_id` を照合します。
  テンプレートの設定要件は [supabase/README.md](../supabase/README.md#3-clerk-jwt-テンプレートの要件) を参照してください。
- Clerk からトークンを取得できないときは anon キーへ黙ってフォールバックせず、`SupabaseAuthTokenError`
  （「認証トークンを取得できませんでした。再ログインしてください。」）を投げます。
  オフラインによる取得失敗は障害（`unreachable`）として扱います。
- Supabase クライアントは userId ごとにメモ化し、未ログインでは作成しません。
- アプリ画面のレイアウトはサーバーで `auth()` を読み、初期認証状態としてクライアントへ渡します（Clerk の読み込み前の描画にだけ使う。[2 章「最初の描画」](#2-データフロー)）。
  同じレイアウトで、お試しの Cookie から残り回数（`trialStateFromCookie`）も読み、`TrialProvider` に渡します。
  Next.js 内部の例外（動的描画への切り替え）は `unstable_rethrow` で投げ直し、それ以外の失敗は `null`（不明）として従来どおり Clerk を待ちます。
- **Third-Party Auth（本番）**: JWT Secret の共有が不要で、RLS ポリシーはそのまま使えます。
  Clerk と Supabase の両方でダッシュボード設定が必要です（[auth-production.md](./auth-production.md)）。
- `proxy.ts` の `clerkMiddleware({ authorizedParties })` には、`https://fuel-lens.gadelog.com`、`NEXT_PUBLIC_APP_URL`、
  `VERCEL_URL` / `VERCEL_BRANCH_URL`（Preview）、開発時の `http://localhost:3000` を許可オリジンとして渡します。

### アカウント削除

設定画面の「アカウント」（`components/AccountPanel.tsx`）から、利用者が自分で削除します。アカウント削除の経路では service_role キーを使わず、
DB のデータは利用者自身の Supabase クライアント（RLS）で消し、サーバー（`DELETE /api/account`）は Clerk のユーザーだけを消します。

1. 「アカウントを削除」→ `useToast().confirm`（すべての車両・記録が消え、元に戻せないこと。先にバックアップを勧める）→ 「削除」と入力すると「完全に削除する」が押せる（バックアップへのページ内リンク `#settings-backup` 付き）。
2. **データの削除**: `stores.deleteAccountData()`（`lib/data/useDataStores.ts`）が `deleteOwnData` を `runWithOutageHandling(…, "write")` で呼ぶ。
   記録 → 車両 → `users` 行の順に削除し（ポリシー `fuel_records_delete_own` / `vehicles_delete_own` / `users_delete_own`。外部キーの `ON DELETE CASCADE` に頼らない。本番 DB の既存の外部キーは削除時の動作を保証できないため）、0 件を確認する。
   給油のお知らせの購読（`push_subscriptions`）は、`0006` で新しく作る `user_id` → `users(id)` の外部キーが必ず `ON DELETE CASCADE` なので、`users` 行の削除で一緒に消える（`0006` 未適用の DB でも削除が失敗しないよう、明示的には消さない）。
   成功したら、この端末のこのユーザーのキャッシュ（`clearUserCaches`）・移行の途中状態（`clearMigrationState`）・選択中の車両の保存値を消す。閲覧専用中はボタンを無効にし、呼んでも日本語の `DataError` で拒否する。
3. **Clerk のユーザーの削除**: `DELETE /api/account`（[api-account.md](./api-account.md)）。204 なら次へ。
4. **ログアウト**: `useClerk().signOut({ redirectUrl: "/?deleted=1" })`（失敗したら `location.assign` で移動）。ランディングの `AccountDeletedNotice` が一度だけ「削除しました」を出し、URL から `deleted` を消す（トーストは画面の移動で消えるため使わない）。

- 2 が失敗したら API は呼ばず、エラーを表示する（何も消えていないか、途中まで消えている。再試行で続きから消せる）。
- 2 の後で 3 が失敗したら「記録と車両は削除しましたが、アカウントを削除できませんでした（エラーID: …）」と表示し、もう一度「完全に削除する」で 2（冪等。その間に既定車両が作られていても消す）と 3 をやり直す。Clerk が 404（削除済み）を返したときも 204 として扱う。
- 未ログインでは、アカウントの代わりに「この端末のデータをすべて削除」（`stores.clearAll()`。`fuel_lens_data` / `fuel_lens_vehicles` を消し、`notifyVehiclesChanged` / `notifyRecordsChanged` で画面を読み込み直す）を出す。
- Clerk のダッシュボードからユーザーを削除した場合は DB の行が残る（webhook は使っていない）。手順は [supabase/README.md 5 章](../supabase/README.md#5-ユーザーのデータを手作業で削除する)。

## 8. バックアップと復元

設定画面（`/settings`。下部タブバー / サイドバーの「設定」から開く）で、全車両・全記録の書き出しと復元を行います。
画面は `components/BackupPanel.tsx`、ロジックは `lib/backup.ts`（JSON）と `lib/csv.ts`（CSV）の純粋関数です。
未ログイン（localStorage）でもログイン中（Supabase）でも使えます。保存先の違いは `useVehicles` / `useFuelRecords` が吸収します。

### 書き出し

| 形式 | ファイル名 | 内容 |
|---|---|---|
| JSON | `fuel-lens-backup-YYYYMMDD-HHmm.json` | 全車両と全記録。復元に使える唯一の形式 |
| CSV | `fuellens_all_YYYY-MM-DD.csv` | 全車両の記録を 1 つにまとめた閲覧用。列は車両・日付・給油量・支払総額・単価・走行距離・燃費・店舗名に、オドメーター・満タン・記録漏れ・燃料種別・メモを加えたもの（[設計書 5 章](./design-fill-chain.md#5-周辺機能)）。復元には使えない |

- JSON は `{ app: "fuel-lens", version: 2, exportedAt, vehicles, records }` の形式です（スキーマバージョン 2。読み込みは 1 も受け付ける）。
  `vehicles` は `id` / `name` / `type` / `created_at` / `distance_mode` / `default_fuel_type` で、**`user_id` は含めません**。`records` は `FuelRecord` の列
  （`id` / `date` / `total_distance` / `fuel_amount` / `gas_station` / `price_per_unit` / `total_cost` / `fuel_efficiency` / `vehicle_id` / `created_at` / `odometer` / `is_full` / `missed_previous` / `fuel_type` / `memo` / `source`）です。
  `source` は任意の付随情報で、バックアップのバージョンは上げません（無い・知らない値は null として読み、ファイルは拒否しません。古いアプリは無視します）。
  version 1 との違いは、車両の `distance_mode` / `default_fuel_type` と、記録の `odometer` / `is_full` / `missed_previous` / `fuel_type` / `memo` が増えたことです。
- 書き出し時に `buildBackup` が値を正規化します（不正な数値は null、不正な日付は `created_at` の日付か書き出し日、id の重複は先勝ち）。
  古いローカルデータの欠損で、自分のバックアップが復元できなくなるのを防ぐためです。記録は日付の昇順に並べます。
- CSV は先頭に UTF-8 の BOM を付け、`=` `+` `-` `@` などで始まる文字列には `'` を付けて数式として実行されないようにします（CSV インジェクション対策）。
  未分類の記録は、既定車両（`vehicles[0]`）の名前で出力します。記録が 0 件のときは書き出しません。

### 復元

復元は **追記のみ** です。既存の車両・記録は削除も上書きもしません。

1. ファイルを選ぶと `parseBackup` が検証します。バックアップは利用者が編集できる信頼できない入力なので、形・型・値域・件数を厳密に確認し、
   既知のキーだけを取り出した新しいオブジェクトを使います。version 1 のファイルは、欠けたフィールドを既定値（トリップ・満タン・記録漏れなし・燃料種別とメモなし）で補い、常に version 2 の形にして返します。上限は車両 500 台・記録 50,000 件・30MB です。
   `app` が `fuel-lens` でない、`version` が 1 でも 2 でもない（新しい版を含む）、ID の重複、不正な日付・数値などは日本語メッセージで拒否します。
2. 既存の全記録を取得し、`planRestore` で計画を立てます。件数プレビュー（新規車両 / 既存に一致 / 追加される記録 / 重複でスキップ）を表示します。
3. 「復元する」を押すと確認ダイアログを出し、了承されたら最新の状態で計画を立て直します（確認中に別タブで変わっても二重登録しないため）。
4. 新規車両を `addVehicles` で追加し、作成された車両の ID で記録の `vehicle_id` を確定（`finalizeRestoreRecords`）してから、`addRecords` で追加します。
   進捗は「記録を追加中… N / M 件」と表示します。

**車両の対応付け**（バックアップの車両を上から順に）:

1. 既存に同じ `id` の車両があれば、それに対応付ける
2. なければ、まだ使っていない既存車両のうち、名前（前後の空白を除く）と種別が一致する最初の車両に対応付ける
3. それもなければ新規作成する

**記録の車両**: バックアップ内の車両を指す記録はその対応先へ入れます。`vehicle_id` が `null`・未分類（`default-*`）・バックアップに無い車両の記録は、
バックアップの先頭車両（書き出し時の既定車両）の対応先へ入れます。バックアップに車両が無ければ、既存の既定車両へ入れます。

**重複（スキップ）判定**: 次のいずれかに当てはまる記録は追加しません。

- 既存に同じ `id` の記録がある
- 既存に、同じ車両（対応付け後）・同じ日付・給油量の差が ±0.01 以内・同じ支払総額の記録がある（null 同士は一致とみなす。既存側の未分類は既存の既定車両とみなす）

**制約と失敗時の動作**:

- 閲覧専用（`readOnly`）中、車両一覧の読み込みエラー中、車両が 0 台のときは、復元ボタンを無効にします。
- ログイン中の記録追加は 100 件ずつの挿入です。途中で失敗すると、追加済みの分は残り、「N 件を追加したところで中断しました。」を含むメッセージを表示します。
  同じファイルをもう一度復元すれば、重複判定により残りだけが追加されます。
- 復元で追加した記録の ID は、未ログインでは `restored-` で始まるローカル採番、ログイン中は DB が採番する UUID になります（バックアップ内の ID は引き継ぎません）。

### 実行の共通化

復元（BackupPanel）と取り込み（ImportPanel）は、確認ダイアログの後の実行を同じコードで行います。

- `lib/restore.ts` の `executeRestore(backup, { vehicles, fetchAllRecords, addVehicles, addRecords }, onProgress?)` が上の手順 3〜4
  （全記録の取り直し → `planRestore` → `addVehicles` → `finalizeRestoreRecords` → `addRecords`）を実行し、
  `{ vehiclesAdded, recordsAdded, skipped, changed }` を返します。進捗は `prepare` → `vehicles`（新規車両があるとき）→ `records`（`done` / `total`）の順に通知します。
  失敗時は `RestoreError` を投げます。メッセージは元のエラー（`addRecords` の「N 件を追加したところで中断しました。…」など）のままです。
- `lib/useRestoreRunner.ts` の `useRestoreRunner` が、処理中フラグ（`"restore"` / `"import"`）、進捗の文言（「準備中…」「車両を追加中…（n 台）」「記録を追加中… d / t 件」）、
  成功・失敗の toast（「復元しました: …」/「取り込みました: …」と、失敗時の「もう一度ファイルを選ぶと、残りを…」）をまとめます。両パネルは `run({ backup, kind })` を呼ぶだけです。
  lib から components に依存しないよう、`toast` は呼び出し側（`useToast()`）から渡します。
- **データ概要の再読み込み**: 実行が終わると（成功・失敗とも）両パネルが `onDone(changed)` を呼び、設定画面は `changed` のときだけ記録数を読み込み直します。
  `changed` は「書き込み（`addVehicles` / `addRecords`）を 1 回でも行った」で、失敗しても途中まで追加済みの可能性があれば `true` です。
  重複だけで何も追加しなかったとき・書き込み前に失敗したときは読み直しません（以前の復元は毎回、取り込みは追加したときだけ読み直していたのを揃えた）。

### インポート（CSV）

設定画面の「インポート」（`components/ImportPanel.tsx`）で、他アプリや FuelLens 自身の CSV を取り込みます。
CSV を `lib/importers/` の純粋関数でバックアップ形式（`FuelLensBackup`、version 2）に変換し、以降は復元と同じ
`planRestore` → 確認 → `addVehicles` → `finalizeRestoreRecords` → `addRecords` の流れで **追記のみ** で追加します。
車両の対応付け・重複判定（同じ車両 + 日付 + 給油量 ±0.01 + 支払総額）も復元と同じなので、同じファイルを 2 回取り込んでも 2 回目は何も追加されません。
閲覧専用・車両一覧の読み込みエラー・車両 0 台のときは無効です。文字コードは UTF-8（壊れていれば Shift_JIS として読み直す。`csvParse.ts` の `decodeCsvBytes`）、上限は 30MB・50,000 件です。

| 形式 | 判定 | 車両 |
|---|---|---|
| Fuelio の CSV | `"## Vehicle"` と `"## Log"` のセクション行がある | 1 台。名前は `## Vehicle` の `Name`（画面で変更可）、種別は推定（画面で変更可） |
| FuelLens の全車両 CSV（設定画面） | ヘッダーが `車両,日付,給油量(L),支払総額(円),単価(円/L),走行距離(km),燃費(km/L),店舗名` | 車両名ごと。種別は同名の既存車両に合わせ、無ければ car |
| FuelLens の車両別 CSV（履歴画面） | ヘッダーが `給油日,走行距離(km),給油量(L),単価(円/L),支払総額(円),燃費(km/L),ガソリンスタンド名` | 1 台。名前はファイル名から推測（画面で変更可） |
| 汎用 CSV（Excel・スプレッドシート・他アプリ） | 上のどれでもない（1 行目を列名とみなす） | 1 台。名前は画面で入力（既定「インポートした車両」） |

**Fuelio の変換**（`lib/importers/fuelio.ts`。列は位置ではなくヘッダー名で探す）:

- `## Log` の `Data`（日付。`yyyy-MM-dd[ HH:mm]` のほか `dd.MM.yyyy`・`MM/dd/yyyy`・`dd/MM/yyyy` も読む。`## Vehicle` の `ImportCSVDateFormat` をヒントにする）、
  `Odo (km)`、`Fuel (litres)`、`Full`、`Price (optional)`、`City (optional)`、`Notes (optional)`、`Missed`、`FuelType`、`VolumePrice`、`UniqueId` を使います。
  マイル・ガロン単位の CSV はエラーにします。
- **車両の距離の入力方式**: 取り込み先が新規の車両なら `distance_mode = 'odometer'` にします（Fuelio は積算距離で記録するため）。
- **新しい列への対応**: `Odo` → `odometer`、`Full` → `is_full`、`Missed` → `missed_previous`、`FuelType` → `fuel_type`
  （Fuelio のコードは番号。既知の対応が無ければ `other`）、`Notes` → `memo` です。
- **区間距離と燃費**: インポータは計算しません。`total_distance` と `fuel_efficiency` は null のまま取り込み、読み取り時に `applyFillChain` が
  オドメーターの差分と部分給油の合算から導出します（先頭の行と `Missed=1` の行は区間距離が null。[10 章](#10-給油の連鎖計算fill-chain)）。
- **金額**: `Price` を支払総額とし、空なら `VolumePrice × 給油量` で補います。単価は `calculateFuelMetrics(null, 給油量, 支払総額)` で計算します（丸めはアプリ全体と同じ）。
- **店舗名**: `City` のみ。`Notes` は店舗名ではなくメモに入れます。
- **車両種別の推定**: `Tank1Capacity` が分かれば 20L 以下を bike、不明（0）なら車名・車種名（`CB` / `PCX` / `カブ` / Kawasaki など）から推定し、既定は car です。
- **ID**: 車両は `fuelio-<車両名の FNV-1a ハッシュ>`、記録は `fuelio-<同>-<UniqueId>`（無ければ `h<日付・積算距離・給油量のハッシュ>`、ファイル内の重複は `-2` …）。
  同じファイルからは同じ ID になります（ただし追加される記録の ID は復元と同じく新しく採番されるため、再取り込みの重複判定は上記の内容一致で行います）。
- 給油以外のセクション（`## Costs` など）は読みません。

**FuelLens CSV の変換**（`lib/importers/fuellensCsv.ts`）: 書き出し時に CSV インジェクション対策で付けた先頭の `'` を外し、日付・給油量・支払総額が読めない行は読み飛ばします。
単価は CSV の値を優先し、空なら `calculateFuelMetrics` で補います（燃費は読み取り時の連鎖計算が決める）。オドメーター・満タン・記録漏れ・燃料種別・メモの列があれば読み、無ければ既定値にします。ID は `fuellens-csv-<車両名と各列のハッシュ>` です。

**汎用 CSV の変換**（`lib/importers/genericCsv.ts`）: 列名から割り当てを推測し（`guessGenericCsvMapping`。日本語・英語、全角・半角。燃費の列は割り当てない）、
利用者が項目ごとに列を選び直せます。必須は日付・給油量・距離で、距離は「区間距離（トリップメーター）」か「積算距離（オドメーター）」を選びます。
トリップなら `total_distance`、オドメーターなら `odometer` に入れ、新しく作る車両の `distance_mode` もそれに合わせます。
名前と種別が一致する既存の車両へ追加するときに方式が違えば、画面で止めて日本語で理由を出します（既存の車両の方式は変えない）。

- 日付は年が先頭の形（`2026/1/5`・`2026-01-05`・`2026.1.5`・`2026年1月5日`。時刻・曜日は無視）と、1970〜2099 年の範囲の Excel の日付シリアル値だけを読みます（月/日/年は読まない）。
- 数値は全角を半角にし、空白・`¥`・`円`・`L`・`ℓ`・`km`・桁区切りを除きます。満タンは はい/いいえ・○/×・TRUE/FALSE・1/0・満タン/部分 など（列が無い・空は満タン）。
- 日付・給油量が読めない行、距離・金額・単価・満タンに読めない値がある行は、推測で埋めずに読み飛ばし、プレビューに行番号と理由を出します。距離が空の行は取り込みます（区間距離・燃費なし）。
- 金額は整数円。単価は CSV の値を使い、無ければ `calculateFuelMetrics(null, 給油量, 金額)` で出します。単価だけのときは金額を作りません。
- 燃費は取り込みません（`fuel_efficiency` は null）。プレビューの燃費も `applyFillChain` で取り込む行だけから計算した参考値です。
- ID は `generic-csv-<日付・給油量・金額・距離・店舗名のハッシュ>`、車両は `generic-csv-v-<車両名のハッシュ>` です。

## 9. PWA

ホーム画面に追加して、アプリのように起動できます。写真アプリの「共有」から FuelLens に画像を送ってスキャンできます（Web Share Target）。
**Service Worker は共有の受け取り、給油のお知らせの表示（[下記](#給油のお知らせweb-push)）、静的ファイル（`/_next/static/`）のキャッシュだけです。HTML やデータはキャッシュせず、オフライン動作には対応していません**（[今後の候補](./roadmap.md)）。

- `app/manifest.ts` が `/manifest.webmanifest` を返します。`name` / `short_name` は `FuelLens`、`start_url` は `/app`、`display` は `standalone`、
  `orientation` は `portrait`、背景色とテーマ色は `#0B0F14`（`ground` トークン）です。`app/layout.tsx` の `metadata.manifest` から参照し、テーマ色は `viewport.themeColor` にも設定しています。
- アイコンは `public/icons/` の `icon-192.png` / `icon-512.png`（通常）と `icon-maskable-512.png`（maskable。余白付きの全面塗り）、
  iOS 用の `public/apple-touch-icon.png`（180x180。`metadata.icons.apple`）です。
- iOS のホーム画面から起動したときのステータスバーは `metadata.appleWebApp.statusBarStyle: "black"`（不透明な黒）です。
  `black-translucent` だと最近の iOS はステータスバーの下にすりガラスの効果を重ね、静止時でもぼけた帯が出るため使いません。
  ページはステータスバーの下から始まるので `env(safe-area-inset-top)` は通常 0 です。`viewport.viewportFit: "cover"` は下の安全領域（タブバー）のために残しています。
  iOS はこの設定をホーム画面に追加した時点で覚えることがあり、変更が効かないときはアイコンを追加し直します。
- iOS でホーム画面から起動したときの起動画像（apple-touch-startup-image）は `public/splash/apple-splash-<幅>x<高さ>.png`（物理ピクセル、縦向きのみ）です。
  `node scripts/generate-startup-images.mjs` が背景 `#0B0F14` の中央に `icon-512.png` を置いて生成し、生成物はコミットします（Vercel では実行しない）。
  端末の一覧は `lib/startupImages.json` が正本で、`lib/startupImages.ts` の `startupImages()` が `metadata.appleWebApp.startupImage` の `{ url, media }` を作ります。
- manifest には `id`（`/app`。`start_url` と同じ値で、省略時の既定と同じ）、`dir`、`categories`、`screenshots`（`public/screenshots/` の 1080x1920 を 3 枚、`form_factor: narrow`）も入っています。
  Google Play 版（TWA）のために `/.well-known/assetlinks.json`（`app/.well-known/assetlinks.json/route.ts`、本体は `lib/assetlinks.ts`）が、環境変数 `ANDROID_ASSETLINKS_SHA256` の署名鍵フィンガープリントを返します（未設定なら 404）。
  `proxy.ts` の matcher は `/.well-known` を除外します。手順は [play-store/README.md](./play-store/README.md)。
- ショートカット（アイコンの長押しメニュー）は「スキャン」`/app?action=scan` と「手動で入力」`/app?action=manual` の 2 つです（アプリ内のスキャンメニューにある「アルバムから選ぶ」`?action=album` はマニフェストには載せていない）。
  `lib/scan/useShortcutActions.ts`（`app/(app)/app/page.tsx` の `ShortcutActionHandler`）が `action` パラメータを 1 回だけ処理し、処理後にパラメータを URL から取り除きます（再読み込みで繰り返し開かないため）。
  `?action=manual` は燃費計算ページ（`/calc`）からの事前入力（`&distance=…&amount=…&cost=…`）も受け付けます（[燃費計算ページ](#燃費計算ページcalc)）。
- **Web Share Target（共有から読み取り）**: `manifest` の `share_target` は `POST /share`（`multipart/form-data`、画像は `image` フィールド、`accept: image/*`）です。
  `params` は `files` だけを宣言し（`title` / `text` / `url` は無し）、テキストやリンクの共有先には FuelLens を出しません。
  **SW が有効なら** 画像はサーバーへ送らず端末内だけで受け渡すので、サイズの上限もサーバー保存もありません。
  SW がまだ無いときはブラウザが画像ごとサーバーへ POST します（下の 4.）。流れは次のとおりです。
  1. 共有先に FuelLens を選ぶと、ブラウザが `/share` へ POST します。
  2. Service Worker（`public/sw.js`）がこの POST だけを横取りし、`crypto.randomUUID()` でワンタイムトークンを作って、
     画像を `{ blob, name, type, at, token }` として IndexedDB（DB `fuel-lens-share` / ストア `inbox` / キー `pending`）に保存し、
     `/app?action=shared&t=<token>` へ 303 リダイレクトします。画像が無い・保存に失敗したときは古い `pending` を削除してから
     `/app?action=share-unavailable` へリダイレクトします（前回の共有画像を誤って読み込まないため）。
     それ以外のリクエストには `respondWith` を呼ばず、ネットワークに任せます。
  3. メイン画面（`lib/scan/useScanPipeline.ts` の `processSharedImage`）が読み込み完了後（ログイン状態の確定後）に `lib/shareInbox.ts` の `takeSharedImage(t)` で画像を取り出して削除します。
     返すのは `token` が URL の `t` と一致し、保存から 10 分以内のものだけです（それ以外は削除して捨て、「共有された画像が見つかりませんでした」と表示）。
     画像は圧縮してプレビューに出しますが、**自動では解析しません**。`/share` へは他のサイトからもフォーム送信（クロスサイト POST）で画像を送り込めるため、
     「共有された画像を読み取りますか？」（`useToast` の confirm、ボタンは「読み取る」）で確認してから、ギャラリーと同じ経路（`/api/analyze` → 確認シート）に流します。
     キャンセルしてもプレビューは残り、プレビュー上の「読み取る」「手動で入力」「次を撮る」から選べます。
     未ログインでもプレビューは表示され、解析の 401 で「AIスキャンにはログインが必要」と案内します（手動入力はログイン不要）。
     処理後は `action` と `t` を URL から取り除きます。
  4. SW がまだ有効でない（インストール直後など）と、ブラウザは画像を含む POST を **サーバーへ送ります**。
     `next.config.ts` の `redirects()` が `content-type: multipart/form-data` の `/share` を **本文を読まずに** `/app?action=share-unavailable` へ 303 で戻し
     （それ以外の `/share` は `/app` へ 303）、画面は「共有された画像を受け取れませんでした。もう一度お試しください」と表示します。
     サーバーは画像を読まず保存もしませんが、通信としては届きます。また Vercel では本文が 4.5 MB を超えると、リダイレクトの前に 413 で拒否されることがあります。
     `redirects()` はメソッドを問わずルーティングの最初に評価されるため、`/share` のルート（`app/share/`）は置いていません。
- **Service Worker の登録**: `components/ServiceWorkerRegister.tsx`（`app/layout.tsx` にマウント）が本番ビルドでのみ `/sw.js` をスコープ `/` で登録します。
  開発中に試すときは `NEXT_PUBLIC_ENABLE_SW=1` を設定します。SW は `install` で `skipWaiting`、`activate` で `clients.claim` し、
  `{ type: "SKIP_WAITING" }` メッセージにも応じます。
- **静的ファイルのキャッシュ（2 回目以降の起動を速くする）**: 同じオリジンの GET `/_next/static/`（ファイル名に内容のハッシュが入り中身が変わらない JS / CSS / フォント）だけを
  Cache Storage の `fuel-lens-static-v1` に cache-first で置きます。キャッシュにあればそれを返し、無ければネットワークから取って `ok` かつ `type: "basic"` の応答だけを保存します（ネットワークの失敗はそのまま返し、代わりの応答は作らない）。
  HTML・RSC・`/api`・別オリジン（Clerk・Google Analytics など）はキャッシュしません。precache はしません。
  デプロイのたびにファイル名が変わって増えるので、保存のあと 150 件（`STATIC_CACHE_MAX_ENTRIES`）を超えた分を古いものから消します（応答は待たせない）。
  キャッシュの持ち方を変えたときは `public/sw.js` の `STATIC_CACHE` の版（`-v1`）を上げます。`activate` で `fuel-lens-static-` で始まる古い版を削除します。
- **sw.js の更新**: `/sw.js` は `public/` の静的ファイルで、`next.config.ts` / `vercel.json` に独自のヘッダーはありません（Next.js / Vercel の既定は `Cache-Control: public, max-age=0, must-revalidate`）。
  登録は既定の `updateViaCache: "imports"` なので、ブラウザは sw.js 本体を HTTP キャッシュを通さずに確認し、変更があれば次の起動で入れ替わります。
  `proxy.ts`（Clerk）のマッチャーは `.js` の静的ファイルを除外するので `/sw.js` は素通しです。`/share` もマッチャーから除外しています（Clerk を通さずにリダイレクトする）。
- **動作確認（Android Chrome）**: 本番 URL（HTTPS）を開いて「ホーム画面に追加」（インストール）し、一度アプリを起動して SW を有効にします。
  フォトアプリで写真を開いて「共有」→ FuelLens を選ぶと、アプリが開いてプレビューと「共有された画像を読み取りますか？」の確認が出ます。
  共有先に出ない場合はインストールし直してください（共有先の登録はインストール時の manifest で決まります）。
- **iOS の制限**: iOS / iPadOS の Safari は `share_target` に対応していないため、共有メニューに FuelLens は出ません。
  iOS ではアプリ内のカメラ／画像選択、またはショートカットの「スキャン」を使います。
- アイコンの再生成: `app/icon.svg` を元に `node scripts/generate-icons.mjs` を実行します（インストール済みの `sharp` を使用。追加の依存なし）。
  生成後に各ファイルの寸法を表示するので確認し、出力されたファイルをコミットします。

### 給油のお知らせ（Web Push）

給油のたびにアプリを思い出してもらうための通知です。**ログイン中の利用者だけ**が、設定画面の「給油のお知らせ」で端末ごとにオンにします。
VAPID の鍵（`NEXT_PUBLIC_VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT`）が無ければ機能全体が無効で、設定画面にも出しません（`lib/push/config.ts`）。
運用（鍵の作り方・Cron・動作確認）は [operations.md 4-10](./operations.md#4-10-給油のお知らせweb-push)。

**オンにする（`components/PushReminderPanel.tsx` → `lib/push/usePushReminder.ts` → `lib/push/browser.ts`）**

CSV の取り込み完了カード（`components/ImportNextStepCard.tsx`）からも同じフックでオンにできます（使えてまだオフのときだけボタン、iPhone の Safari のタブではホーム画面に追加の案内だけ。判定は `pushOfferOf`）。

1. 使える環境かを `detectPushSupport`（`lib/push/support.ts`）で判定し、使えなければスイッチを無効にして理由を出す。
   iPhone / iPad は **ホーム画面に追加した PWA（iOS 16.4 以上）でだけ** 使える（Safari のタブでは追加を案内、PWA でも API が無ければ iOS の更新を案内）。通知がブロック済みなら設定での許可を案内する。
   iOS の案内文は環境に関わらず常にスイッチの下に出す。障害中（閲覧専用）は切り替えを無効にする。
2. スイッチを押すと、最初に `Notification.requestPermission()` を呼ぶ（iOS はユーザー操作の直後でないと許可を求められない）。
3. 既存の購読があれば自分の行を消して解除し、`pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })` で作り直す
   （前に同じ端末でログインしていた別のアカウントの購読のエンドポイントを無効にするため）。
4. 利用者自身の Clerk JWT（RLS）で `push_subscriptions` に `{ user_id, endpoint, p256dh, auth }` を insert する。保存に失敗したら購読を解除して日本語のエラーを出す（オンに見えて届かない状態を作らない）。

オフにするときは自分の行を削除してから購読を解除します（行を消せなくても解除すれば以後は届かず、サーバーが 404 / 410 で行を無効にする）。
画面の「オン」の表示は、ブラウザの購読があり・通知が許可され・DB に `enabled` の行があるときだけです。

**送る（Vercel Cron → `GET /api/push/reminders` → `lib/server/push/reminderHandler.ts`）**

- 1 日 1 回（`0 9 * * *` UTC = 18:00 JST 頃）。認証は keepalive と同じ `CRON_SECRET`。service_role キーで RLS を迂回し、
  `enabled = true` の購読と、利用者ごとの直近 11 件の記録の `id` / `date` だけを読む（全車両まとめて）。VAPID の鍵か service_role キーが無ければ何もせず 200 `{ skipped }`。
- 判定は `decideReminder`（`lib/push/reminder.ts`。純粋関数）:
  - 間隔 = 記録が 3 件以上なら直近の記録どうしの間隔（同じ日の記録 = 0 日は除く）の中央値を整数日に丸めて 3〜60 日に収めたもの。足りなければ 14 日。
  - 最後の記録の日（日本時間の暦日）から間隔以上たっていれば送る。Cron が遅れても、過ぎていれば次の実行で送る。
  - 同じ記録（`last_notified_record_id`）には 2 回送らない。最後に送ってから 20 時間以内も送らない（Cron の二重実行・手動実行）。
- 本文は「前回の給油から N 日です。給油したらレシートとメーターを撮っておきましょう」、タイトルは「給油のお知らせ」、タップ先は `/app?action=scan`。
  送れたら `last_notified_record_id` / `last_notified_at` を保存し、404 / 410 が返った購読は `enabled = false` にする。それ以外の失敗はその購読だけ飛ばして続ける。
  エンドポイントや鍵はログに出さない（購読の id だけ）。
- `public/sw.js` の `push` が JSON（`ReminderPayload`）を通知にし（読めなければ既定の文言）、`notificationclick` が同じオリジンの URL だけを開く（開いている画面があれば前面に出して移動）。
  SW のキャッシュしない方針は変えていません。

## 10. 給油の連鎖計算（fill chain）

オドメーターモード、部分給油、記録漏れ（`missed_previous`）に対応するため、区間距離と燃費は **保存値ではなく読み取り時に導出** します。
仕様の正本は [design-fill-chain.md](./design-fill-chain.md)（2 章が計算、3 章が責務）、実装は `lib/fillChain.ts` の純粋関数 `applyFillChain(records, vehicle)` です。
入力は変更せず、`total_distance`（オドメーターモードのみ）と `fuel_efficiency` を上書きした新しい配列を返します。

### 計算ルール

車両ごとに、記録を **日付昇順 → オドメーター昇順 → `created_at` 昇順 → `id`** で並べ（`sortForChain`）、先頭から順に決めます。

- **区間距離**: トリップモードは入力された `total_distance`。オドメーターモードは `odometer − それまでの記録の odometer の最大値`（running max）
  （基準が無い、`odometer` が null、基準以下のとき（打ち間違いで値が戻った記録。基準は更新しない）は null）。
  オドメーターモードで `missed_previous` が true なら null（区間が信頼できない）。基準は `odometer` が基準より大きければ進みます。
  進められなかった（`odometer` が null か基準以下の）ときは、次に基準を進める記録を先頭扱い（距離 null、基準をその値にする）にします（間の持ち越し行はそのまま持ち越し行）。
  トリップモードの `missed_previous` の記録は入力した `total_distance` を保持し（編集で消さない）、燃費だけ null にします（run は切れる）。
- **持ち越し行（carry row）**: オドメーターモードで、`odometer` が null か基準以下のために区間が出せなかった記録（`missed_previous` ではない）。
  基準が進まないので、次に区間が出た記録の距離に持ち越し行の分も含まれます。そのため持ち越し行は **run を切らず**、燃費は null、給油量は run に積み上げます（部分給油と同じ扱い。満タン給油でも run を閉じない）。
  例: A(1000 km, 30 L) → B(オドメーターなし, 20 L) → C(1600 km, 20 L) は C が 600 km、600 ÷ (20 + 20) = 15.00。1000 → 1300 → 130 → 1600（各 20 L）は null / 15.00 / null / 7.50。
- **燃費**: 直前の満タン給油の次の記録から数えた「走行区間（run）」を単位にします。run が切れるのは `missed_previous` の記録と、トリップモードで区間距離が null の記録だけです。
  切った記録自身は新しい run に含めず（燃費 null、給油量も持ち越さない）、新しい run は **その次の記録から** 始まります。
  例: 5000 → 5200 → 5300（記録漏れ, 1.5 L）→ 5500（4.0 L）は、5500 が区間 200 km（基準は 5300）で 200 ÷ 4.0 = 50.00。
  - 部分給油（`is_full = false`）: 燃費は null。距離と給油量は run に積み上がり、**次の満タン給油でまとめて計算**します。
  - 満タン給油: run 内のすべての記録で距離と給油量が分かり、Σ給油量 > 0 のとき `Σ距離 / Σ給油量`（小数第 2 位）。それ以外は null。
  - 全件が満タンで記録漏れも無いトリップモードでは、従来の `距離 / 給油量` と一致します。
- 単価（`price_per_unit`）は従来どおり `total_cost / fuel_amount`。`fuel_type` と `memo` は計算に関与しません。

### 読み取りと書き込みの責務

- **読み取り**: `useFuelRecords` は `records`（選択中の車両の方式）と `fetchAllRecords`（車両ごと。未分類は既定車両）で `applyFillChain` を適用します。
  UI・統計・CSV・バックアップが見る値は常に導出値です。
- **統計**: `applyFillChain` は燃費が出た記録（run を閉じた満タン給油）にだけ、保存しない導出値 `run_distance` / `run_fuel` / `run_cost`
  （その run の Σ区間距離・Σ給油量・Σ支払総額。支払総額の無い記録を含む run は `run_cost = null`）を付けます。
  `lib/stats/` の `summarize` は平均燃費（Σ`run_distance` ÷ Σ`run_fuel`）と円/km（Σ`run_cost` ÷ Σ`run_distance`）を run 単位で求め、
  持ち越し行・部分給油で分子と分母の区間がずれないようにします。平均単価・合計値・燃費の単純平均は記録ごと（部分給油も合計に含める）。
  全件が満タンのトリップモードでは従来の値と同じです。`run_*` は `pickRecordColumns`・移行・バックアップ・CSV のどれにも含まれません。
- **書き込み**: フォームは自分の記録について導出できる値（`previewInChain` の `fuel_efficiency` と、オドメーターモードの区間距離、単価）を計算して保存します。
  隣の記録の保存値が古くなっても、読み取り時の再計算で正しく表示されるため、DB を追いかけて更新しません。
- **フォームのオドメーター**: オドメーターモードでオドメーターが必須なのは手動の新規記録だけです（`useRecordForm` の `odometerRequiredFor`）。
  既存の記録の編集とスキャン結果は未入力でも保存でき、「オドメーターを入力すると区間距離を自動計算します」と注意を出します（保存される区間距離は null で、連鎖計算では持ち越し行）。
- **フォームのプレビュー**: `previewInChain(records, vehicle, candidate)` は、入力中の記録（候補）を 1 台分の記録に差し込んで連鎖計算の本体を走らせ、
  候補の `total_distance` / `fuel_efficiency`、run に合算した部分給油・持ち越し行の件数 `runCount`、直前の基準 `base`（前回のオドメーター）と `baseStale` を返します。
  編集中の記録は同じ ID の記録を置き換え（created_at と id は保存値のまま。一覧から消えていたら新規として扱う）、新規は「いま」の代わりの最大の created_at で追加するので、
  同じ日付の記録の中での位置（オドメーター順、created_at の無い古い記録より前）も含めて保存後の連鎖計算と一致します。
  `useRecordForm` は日付・オドメーター・区間距離・給油量・支払総額・満タン・記録漏れの入力が変わるたびに計算し直します（入力途中の不正な日付の間は開いたときの日付の位置）。
  `records` はフォームを開いたとき（`reset`）に渡した一覧です。保存する導出値は読み取り時に再計算されるので、開いている間に一覧が再読み込みされても保存結果は正しく表示されます。
  直前の記録漏れで基準が無いとき（`baseStale`）は「記録漏れの直後のため区間は計算できません」と表示します。
  元の記録の燃費は、算出元（日付・区間距離・オドメーター・給油量・満タン・記録漏れ）を変えるまで保存値を表示・保存します（インポートした値などを店舗名だけの編集で書き換えない）。
- **互換性**: 既存の記録は `is_full = true`・`missed_previous = false`・`odometer = null` として扱われ、トリップモードの車両の表示と計算は変わりません。
- **補助関数**: `previewInChain`（フォームのプレビュー。上記）、`normalizeRecord` / `normalizeVehicle`（新しい列の既定値補完）、
  `FUEL_TYPES` / `FUEL_TYPE_LABELS`（燃料種別の一覧と表示名）、`MEMO_MAX_LENGTH`（200）。

## 11. 統計

`/stats` は選択中の車両の記録（連鎖計算済み）を期間フィルタ（`filterByPeriod`）で絞り、`lib/stats/` の純粋関数で集計します。
平均燃費・円/km を run 単位で求める理由は [10 章](#10-給油の連鎖計算fill-chain) の「統計」を参照してください。
画面が使う値（期間フィルタ後の記録、サマリー、各グラフの系列と軸、スタンド比較の表示行と棒の長さ、前回比）は純粋関数 `buildStatsModel`（`lib/stats/model.ts`）が一度に導出し、`app/(app)/stats/_components/` の部品は model の一部を受け取って描画するだけです。

画面の構成（上から。スマホは 1 カラム、PC は 2 カラム）:

| 部品 | 内容 |
|---|---|
| `PeriodFilter` | 期間の `SegmentedControl`（3ヶ月 / 6ヶ月 / 1年 / 全期間）と、日付不明の記録の注記 |
| `EfficiencyHero`（`SummaryCards.tsx`）+ `EfficiencyChart` | 平均燃費（大きな数値。Σkm/ΣL）と最高・最低、単純平均の補足。同じカードの下半分に燃費の推移グラフ（平均線つき） |
| `CostSummary`（`SummaryCards.tsx`） | 「費用」のグループリスト（給油代の合計・1kmあたり・平均単価・給油回数） |
| `MonthlyCostChart` | 「月ごとの給油代」 |
| `PriceTrendChart` | 「単価の推移」（平均線と前回比 / 30日平均比 / 90日平均比のチップ） |
| `StatsSkeleton` / `ChartEmpty` / `AverageTick` | 読み込み中 / 点が足りないときの空表示 / 平均線の目盛りラベル |

PC は 2 カラムで、左上が `EfficiencyHero`、右上が `CostSummary`、下段が月ごと・単価のグラフです。グラフの色・フォントは `chartTheme.ts`（SVG の属性には Tailwind のクラスが効かないため、トークンと同じ値を複製している。[design-system.md](./design-system.md#recharts-の色)）。

### 単価トレンドとスタンド比較

> スタンド比較（店舗別の平均単価）は 2026-10-08 に画面から外しました（利用者の要望）。部品 `app/(app)/stats/_components/StationComparison.tsx`（どこからも使われていない）と `lib/stats/prices.ts` / `stationRows.ts` の計算・テストは残しています。

- **単価**: 記録の `price_per_unit`（正の値）を使い、無ければ支払総額 ÷ 給油量を `calculateFuelMetrics` と同じ 0.1 円単位で丸めて補います（`recordPrice`）。
- **単価の推移**: `buildPriceSeries` が日付の有効な記録を日付昇順（同日は id 順）に並べます。2 点未満は空表示です。
  平均線は期間の平均単価（Σ支払総額 ÷ Σ給油量。費用の「平均単価」と同じ規則）で、目盛りは `buildPriceAxis` が小数第 1 位で作ります。
  見出しの「前回比 / 30日平均比 / 90日平均比」は `priceDelta` で、最新の単価から 1 つ前の単価、最新の給油日から遡って 30 日 / 90 日以内の
  ほかの給油の単価の単純平均を引いた値です。最新の給油についての表示なので、比較の基準が欠けないよう期間フィルタを掛けない全記録で求めます。
- **スタンド別の単価**: `summarizeStations` が店舗名を `lib/stations.ts` の `stationKey` でまとめます。キーは「ブランド + 店舗名」で、
  NFKC 正規化（全角・半角）、会社の種類（(株)・株式会社・(有) など）、ブランドの別名（ENEOS / エネオス / Dr.Drive、出光 / apollostation / 昭和シェル、
  JA-SS / JA−SS / JAーSS など）、「セルフ」、空白と区切り記号（U+2212 のマイナス記号、かなの後ろ以外の「ー」を含む）、末尾の「店」「SS」の違いを吸収します
  （例: 「ENEOS セルフつつじヶ丘」と「ＥＮＥＯＳ　セルフつつじヶ丘店」は同じスタンド）。
  別名は単語の途中では一致させません。英字の別名は前後が英字でないとき、カタカナの別名は前後がカタカナ・「ー」でないとき（隣が「セルフ」なら可）だけ一致します
  （「コスモス薬品」「シェルター」「オートモービル」はブランドなし）。他の名前に紛れやすい「日石」「日本石油」「ゼネラル」は辞書に入れていません
  （「朝日石油」「西日本石油」はブランドなしで、名前全体がキーに残ります）。
  表示名はグループ内で最も多い表記（`normalizeStationName` で正規化。末尾の「店」は残す）です。
  平均単価は Σ支払総額 ÷ Σ給油量（両方がある記録のみ。無ければ単価の単純平均）、並びは給油回数の降順で、画面には上位 8 件と「他 n 件」を出します。
  棒の長さは表示中のスタンドの平均単価の最安を 15%、最高を 100% とした線形の目盛りです（差が数円でも見分けられるように。1 件だけ・全て同額なら 100%）。
  「最安」は単価の分かる給油（`pricedVisits`）が 2 回以上のスタンドが 2 件以上あるときだけ、その中で平均単価が最も安いものに付けます
  （同額なら `pricedVisits`、さらに給油回数の多い方）。
  ブランド辞書（`STATION_BRANDS`）は判定用の小さな一覧で、外部のデータは参照しません。店舗名の無い記録はスタンド別には出ませんが、平均単価には含めます。
