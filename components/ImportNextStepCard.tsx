"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell, Smartphone, X } from "lucide-react";

import { primaryButtonClass, secondaryButtonClass } from "@/components/settingsUi";
import { IconButton } from "@/components/ui";
import { IOS_PUSH_NOTE, pushOfferOf } from "@/lib/push/support";
import { usePushReminder } from "@/lib/push/usePushReminder";
import { useAddToHomeScreen } from "@/lib/useAddToHomeScreen";

export interface ImportNextStepCardProps {
  /** 追加した記録の件数 */
  recordsAdded: number;
  /** 追加した車両の台数 */
  vehiclesAdded: number;
  /** 取り込み先がオドメーター入力方式の車両（Fuelio など）か。true ならオドメーターを撮る案内にする */
  odometerMode: boolean;
  /** 閲覧専用（クラウド障害中）。お知らせをオンにするボタンを出さない */
  readOnly: boolean;
  onDismiss: () => void;
}

/**
 * 取り込みが終わった後に、次の給油からの記録方法（写真 1 枚）を案内する小さなカード。
 * 記録が 1 件も追加されなかったとき・失敗したときは呼び出し側が出さない。
 * 取り込んだ後に記録が続かないことが多いので、使える端末では「給油のお知らせ」と「ホーム画面に追加」も案内する
 * （判定は lib/push/support.ts の pushOfferOf と lib/useAddToHomeScreen.ts。どちらも当てはまらなければ出さない）。
 */
export default function ImportNextStepCard({
  recordsAdded,
  vehiclesAdded,
  odometerMode,
  readOnly,
  onDismiss,
}: ImportNextStepCardProps) {
  const push = usePushReminder();
  const [enabledHere, setEnabledHere] = useState(false);
  const a2hs = useAddToHomeScreen(true);
  const pushOffer = pushOfferOf({
    available: push.available,
    support: push.support,
    loading: push.loading,
    enabled: push.enabled,
    enabledHere,
    readOnly,
  });
  const a2hsGuide = a2hs.visible ? a2hs.guide : null;

  const handleEnablePush = async () => {
    if (await push.setPushEnabled(true)) setEnabledHere(true);
  };

  const photo = odometerMode ? "レシートとメーターパネル（オドメーター）" : "レシートとトリップメーター";
  return (
    <section aria-labelledby="import-next-step-title" className="rounded-2xl border border-border bg-surface-2 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 id="import-next-step-title" className="text-sm font-bold text-ink">
            取り込みが終わりました
          </h3>
          <p className="num mt-0.5 text-xs text-sub">
            記録 {recordsAdded} 件{vehiclesAdded > 0 ? `・車両 ${vehiclesAdded} 台` : ""}を追加しました
          </p>
        </div>
        <IconButton aria-label="閉じる" variant="ghost" onClick={onDismiss}>
          <X className="h-[18px] w-[18px]" aria-hidden="true" />
        </IconButton>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-ink">
        次の給油からは、{photo}を 1 枚に撮るだけで記録できます。
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Link href="/app" className={primaryButtonClass}>
          記録の画面へ
        </Link>
        <Link href="/history" className={secondaryButtonClass}>
          履歴を見る
        </Link>
      </div>
      {(pushOffer || a2hsGuide) && (
        <div className="mt-4 border-t border-border pt-3">
          <h4 className="text-xs font-bold text-sub">次の給油を忘れないために</h4>
          <ul className="mt-2 space-y-3">
            {pushOffer && (
              <li className="flex items-start gap-2.5">
                <Bell className="mt-0.5 h-[18px] w-[18px] shrink-0 text-accent" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  {pushOffer === "button" && (
                    <>
                      <p className="text-sm leading-relaxed text-ink">いつもの間隔を過ぎたら、通知でお知らせします。</p>
                      <button
                        type="button"
                        onClick={() => void handleEnablePush()}
                        disabled={push.working}
                        className={`mt-2 w-full ${secondaryButtonClass}`}
                      >
                        給油のお知らせをオンにする
                      </button>
                    </>
                  )}
                  {pushOffer === "ios-note" && (
                    <p className="text-sm leading-relaxed text-ink">給油のお知らせ: {IOS_PUSH_NOTE}</p>
                  )}
                  {pushOffer === "enabled" && <p className="text-sm leading-relaxed text-ink">お知らせはオンです</p>}
                </div>
              </li>
            )}
            {a2hsGuide && (
              <li className="flex items-start gap-2.5">
                <Smartphone className="mt-0.5 h-[18px] w-[18px] shrink-0 text-accent" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  {a2hsGuide.mode === "prompt" ? (
                    <>
                      <p className="text-sm leading-relaxed text-ink">ホーム画面から、ワンタップで開けます。</p>
                      <button
                        type="button"
                        onClick={() => void a2hs.install()}
                        className={`mt-2 w-full ${secondaryButtonClass}`}
                      >
                        ホーム画面に追加
                      </button>
                    </>
                  ) : (
                    <p className="text-sm leading-relaxed text-ink">
                      ホーム画面に追加すると、ワンタップで開けます。{a2hsGuide.steps}
                    </p>
                  )}
                </div>
              </li>
            )}
          </ul>
        </div>
      )}
    </section>
  );
}
