"use client";

import { useId } from "react";

import { captionClass } from "@/components/settingsUi";
import { GroupedList, Section } from "@/components/ui";
import { DEFAULT_INTERVAL_DAYS } from "@/lib/push/reminder";
import { IOS_PUSH_NOTE } from "@/lib/push/support";
import { usePushReminder } from "@/lib/push/usePushReminder";

export interface PushReminderPanelProps {
  /** 閲覧専用（クラウド障害中）。切り替えを無効にする */
  readOnly: boolean;
}

/**
 * 設定画面の「給油のお知らせ」（Web Push）。ログイン中で、VAPID の公開鍵が設定されているときだけ出す。
 * オンにすると通知の許可を求めて購読を保存し、サーバーの Cron（/api/push/reminders）が
 * 前回の給油からいつもの間隔を過ぎた日に 1 回だけ通知する（lib/push/reminder.ts）。
 */
export default function PushReminderPanel({ readOnly }: PushReminderPanelProps) {
  const labelId = useId();
  const hintId = useId();
  const { available, support, enabled, loading, working, setPushEnabled } = usePushReminder();

  if (!available) return null;

  const disabled = readOnly || loading || working || !support?.ok;
  const checked = enabled && !!support?.ok;

  return (
    <Section title="給油のお知らせ">
      <GroupedList>
        <div className="flex min-h-[46px] w-full items-center gap-3 px-4 py-2.5 text-ink">
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span id={labelId} className="text-[15px]">
              給油のお知らせ
            </span>
            <span id={hintId} className="break-words text-xs leading-relaxed text-sub">
              前回の給油から、いつもの間隔（記録が少ないうちは {DEFAULT_INTERVAL_DAYS} 日）を過ぎた日に 1 回だけ通知します
            </span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-labelledby={labelId}
            aria-describedby={hintId}
            disabled={disabled}
            onClick={() => void setPushEnabled(!checked)}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors after:absolute after:-inset-2 after:content-[''] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60 ${
              checked ? "bg-accent" : "bg-surface-2 ring-1 ring-inset ring-border"
            }`}
          >
            <span
              aria-hidden="true"
              className={`inline-block h-5 w-5 rounded-full shadow transition-transform ${
                checked ? "translate-x-6 bg-ground" : "translate-x-1 bg-sub"
              }`}
            />
          </button>
        </div>
      </GroupedList>
      {support && !support.ok && <p className="px-4 text-xs leading-relaxed text-warn">{support.reason}</p>}
      {readOnly && <p className={captionClass}>クラウドに接続できない間は切り替えられません。</p>}
      <p className={captionClass}>{IOS_PUSH_NOTE}この端末だけの設定です。ほかの端末でも受け取るには、それぞれでオンにしてください。</p>
    </Section>
  );
}
