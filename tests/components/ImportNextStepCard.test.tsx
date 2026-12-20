import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ImportNextStepCard from "@/components/ImportNextStepCard";
import type { PushReminderState } from "@/lib/push/usePushReminder";
import { renderWithProviders } from "../setup/render";

const push = vi.hoisted(() => ({ state: null as PushReminderState | null }));
vi.mock("@/lib/push/usePushReminder", () => ({ usePushReminder: () => push.state }));

function pushState(over: Partial<PushReminderState> = {}): PushReminderState {
  return {
    available: false,
    support: null,
    enabled: false,
    loading: false,
    working: false,
    setPushEnabled: vi.fn(async () => false),
    ...over,
  };
}

describe("ImportNextStepCard", () => {
  beforeEach(() => {
    push.state = pushState();
  });

  it("トリップ入力方式: トリップメーターを撮る案内と 2 つのリンクを出す", () => {
    renderWithProviders(
      <ImportNextStepCard recordsAdded={26} vehiclesAdded={1} odometerMode={false} readOnly={false} onDismiss={() => {}} />,
    );
    expect(screen.getByRole("heading", { name: "取り込みが終わりました" })).toBeInTheDocument();
    expect(screen.getByText(/記録 26 件・車両 1 台を追加しました/)).toBeInTheDocument();
    expect(screen.getByText(/レシートとトリップメーターを 1 枚に撮るだけ/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "記録の画面へ" })).toHaveAttribute("href", "/app");
    expect(screen.getByRole("link", { name: "履歴を見る" })).toHaveAttribute("href", "/history");
  });

  it("オドメーター入力方式: オドメーターを撮る案内にする（車両が増えないときは車両数を出さない）", () => {
    renderWithProviders(
      <ImportNextStepCard recordsAdded={3} vehiclesAdded={0} odometerMode readOnly={false} onDismiss={() => {}} />,
    );
    expect(screen.getByText(/メーターパネル（オドメーター）を 1 枚に撮るだけ/)).toBeInTheDocument();
    expect(screen.queryByText(/車両 0 台/)).not.toBeInTheDocument();
  });

  it("閉じるボタンで onDismiss を呼ぶ", async () => {
    const onDismiss = vi.fn();
    renderWithProviders(
      <ImportNextStepCard recordsAdded={1} vehiclesAdded={0} odometerMode={false} readOnly={false} onDismiss={onDismiss} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "閉じる" }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("お知らせもホーム画面に追加も使えないときは、次の給油の案内を出さない", () => {
    renderWithProviders(
      <ImportNextStepCard recordsAdded={1} vehiclesAdded={0} odometerMode={false} readOnly={false} onDismiss={() => {}} />,
    );
    expect(screen.queryByText("次の給油を忘れないために")).not.toBeInTheDocument();
  });

  it("お知らせが使えてオフなら、オンにするボタンを出し、オンにしたらオンの表示にする", async () => {
    const setPushEnabled = vi.fn(async () => true);
    push.state = pushState({ available: true, support: { ok: true }, setPushEnabled });
    const card = () => (
      <ImportNextStepCard recordsAdded={1} vehiclesAdded={0} odometerMode={false} readOnly={false} onDismiss={() => {}} />
    );
    const { rerender } = renderWithProviders(card());
    expect(screen.getByText("次の給油を忘れないために")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "給油のお知らせをオンにする" }));
    expect(setPushEnabled).toHaveBeenCalledWith(true);
    push.state = { ...push.state!, enabled: true };
    rerender(card());
    expect(await screen.findByText("お知らせはオンです")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "給油のお知らせをオンにする" })).not.toBeInTheDocument();
  });

  it("閲覧専用のときはオンにするボタンを出さない", () => {
    push.state = pushState({ available: true, support: { ok: true } });
    renderWithProviders(
      <ImportNextStepCard recordsAdded={1} vehiclesAdded={0} odometerMode={false} readOnly onDismiss={() => {}} />,
    );
    expect(screen.queryByRole("button", { name: "給油のお知らせをオンにする" })).not.toBeInTheDocument();
  });
});
