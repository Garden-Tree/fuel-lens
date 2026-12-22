import type { LucideIcon } from "lucide-react";

export type FlowStep = { icon: LucideIcon; label: string };

/** 手順をアイコンと短い語で横に並べる図（公開ガイド用）。番号と矢印は飾りなので、順番は ol で伝える */
export default function StepFlow({ steps, label }: { steps: readonly FlowStep[]; label: string }) {
  return (
    <ol aria-label={label} className="flex list-none! pl-0!">
      {steps.map(({ icon: Icon, label: text }, i) => (
        <li key={text} className="relative mt-0! flex-1 px-1 text-center">
          {i > 0 && (
            <span aria-hidden="true" className="absolute left-0 top-7 h-0.5 w-[calc(50%-32px)] bg-border" />
          )}
          {i < steps.length - 1 && (
            <span aria-hidden="true" className="absolute right-0 top-7 h-0.5 w-[calc(50%-32px)] bg-border" />
          )}
          <span className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-line bg-surface text-accent">
            <Icon className="h-6 w-6" aria-hidden="true" />
            <span aria-hidden="true" className="num absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-[11px] font-bold text-ground">
              {i + 1}
            </span>
          </span>
          <span className="mt-2 block text-[13px] font-medium leading-5 text-ink">{text}</span>
        </li>
      ))}
    </ol>
  );
}
