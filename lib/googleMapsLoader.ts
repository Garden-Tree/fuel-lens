/**
 * Google マップ（Maps JavaScript API）を 1 回だけ読み込む。ブラウザ専用。
 * 鍵が無効・リファラーの制限に合わないときは、読み込みは成功したように見えて gm_authFailure が呼ばれるので、それも失敗として知らせる。
 */
const CALLBACK = "__fuelLensMapsReady";
const TIMEOUT_MS = 20_000;

type MapsWindow = Window & { [CALLBACK]?: () => void; gm_authFailure?: () => void };

let loading: Promise<void> | null = null;
let authFailed = false;
const authListeners = new Set<() => void>();

/** 鍵が拒まれたときに呼ぶ（すでに拒まれていればすぐ呼ぶ）。戻り値で解除する */
export function onMapsAuthFailure(listener: () => void): () => void {
  if (authFailed) listener();
  authListeners.add(listener);
  return () => authListeners.delete(listener);
}

export function loadGoogleMaps(apiKey: string): Promise<void> {
  loading ??= new Promise<void>((resolve, reject) => {
    const w = window as MapsWindow;
    const script = document.createElement("script");
    const giveUp = (reason: string) => {
      clearTimeout(timer);
      script.remove();
      // 通信が戻ってから開き直せるよう、次の呼び出しでは読み込み直す
      loading = null;
      reject(new Error(reason));
    };
    const timer = setTimeout(() => giveUp("地図の読み込みがタイムアウトしました"), TIMEOUT_MS);
    w[CALLBACK] = () => {
      clearTimeout(timer);
      resolve();
    };
    w.gm_authFailure = () => {
      authFailed = true;
      authListeners.forEach((listener) => listener());
    };
    const params = new URLSearchParams({
      key: apiKey,
      v: "weekly",
      language: "ja",
      region: "JP",
      libraries: "geometry",
      loading: "async",
      callback: CALLBACK,
    });
    script.src = `https://maps.googleapis.com/maps/api/js?${params}`;
    script.async = true;
    script.onerror = () => giveUp("地図を読み込めませんでした");
    document.head.append(script);
  });
  return loading;
}
