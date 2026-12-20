"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@clerk/nextjs";

import { useToast } from "@/components/Toast";
import { notifyPushEnabledChanged, PUSH_ENABLED_CHANGED_EVENT, useWindowEvent } from "@/lib/events";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { clientVapidPublicKey } from "@/lib/push/config";
import { disablePush, enablePush, PushSetupError, readPushEnabled } from "@/lib/push/browser";
import { detectPushSupport, type PushSupport } from "@/lib/push/support";

function readSupport(): PushSupport {
  const nav = navigator as Navigator & { standalone?: boolean };
  return detectPushSupport({
    userAgent: nav.userAgent,
    platform: nav.platform ?? "",
    maxTouchPoints: nav.maxTouchPoints ?? 0,
    hasServiceWorker: "serviceWorker" in nav,
    hasPushManager: "PushManager" in window,
    hasNotification: "Notification" in window,
    standalone: window.matchMedia?.("(display-mode: standalone)").matches || nav.standalone === true,
    permission: "Notification" in window ? Notification.permission : null,
  });
}

export type PushReminderState = {
  /** ログイン中で VAPID の公開鍵がある（false なら何も出さない） */
  available: boolean;
  /** 環境の判定（マウント前は null） */
  support: PushSupport | null;
  enabled: boolean;
  loading: boolean;
  working: boolean;
  /** オン / オフを切り替える。結果は日本語の toast で知らせる。オンにできたら true */
  setPushEnabled: (next: boolean) => Promise<boolean>;
};

/**
 * 給油のお知らせ（Web Push）の状態と切り替え。設定画面の PushReminderPanel と取り込み完了カードで共有する。
 * ブラウザの値はマウント後に読む（サーバー描画と一致させる）。
 */
export function usePushReminder(): PushReminderState {
  const { isSignedIn, userId, getToken } = useAuth();
  const { toast } = useToast();
  const vapidKey = clientVapidPublicKey();

  const [support, setSupport] = useState<PushSupport | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    if (!vapidKey || !isSignedIn || !userId) return;
    let cancelled = false;
    const s = readSupport();
    setSupport(s);
    if (!s.ok) {
      setLoading(false);
      return;
    }
    setLoading(true);
    readPushEnabled(getSupabaseClient(userId, getToken), userId)
      .then(on => {
        if (!cancelled) setEnabled(on);
      })
      .catch(e => console.error("お知らせの状態を確認できませんでした:", e))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [vapidKey, isSignedIn, userId, getToken]);

  // 同じ画面の別のインスタンス（取り込み完了カードと設定のスイッチ）で切り替えたらそろえる
  useWindowEvent(PUSH_ENABLED_CHANGED_EVENT, event => {
    const detail = (event as CustomEvent<unknown>).detail;
    if (typeof detail === "boolean") setEnabled(detail);
  });

  const available = !!vapidKey && !!isSignedIn && !!userId;

  const setPushEnabled = async (next: boolean): Promise<boolean> => {
    if (!vapidKey || !userId || working || !support?.ok) return false;
    setWorking(true);
    const supabase = getSupabaseClient(userId, getToken);
    try {
      if (next) {
        await enablePush(supabase, userId, vapidKey);
        setEnabled(true);
        notifyPushEnabledChanged(true);
        toast("給油のお知らせをオンにしました", { type: "success" });
      } else {
        await disablePush(supabase, userId);
        setEnabled(false);
        notifyPushEnabledChanged(false);
        toast("給油のお知らせをオフにしました", { type: "success" });
      }
      return next;
    } catch (e) {
      if (!(e instanceof PushSetupError)) console.error(e);
      toast(e instanceof PushSetupError ? e.message : "お知らせの設定を変更できませんでした。", { type: "error" });
      // 許可を拒否した直後などは、使えない理由（ブロック中）を出し直す
      setSupport(readSupport());
      return false;
    } finally {
      setWorking(false);
    }
  };

  return { available, support, enabled, loading, working, setPushEnabled };
}
