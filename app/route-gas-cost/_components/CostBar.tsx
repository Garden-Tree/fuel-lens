/** 凡例の色の点 */
export function Dot({ className }: { className: string }) {
  return <span aria-hidden="true" className={`mr-1.5 inline-block h-2.5 w-2.5 rounded-full ${className}`} />;
}

/** 高速代（青）とガソリン代（緑）を積んだ横棒。金額は横に文字で出すので、棒は読み上げない */
export default function CostBar({ gas, toll, max, className }: { gas: number; toll: number | null; max: number; className: string }) {
  return (
    <span aria-hidden="true" className={`flex w-full ${className}`}>
      {toll != null && <span className="h-full rounded-l-md bg-accent" style={{ width: `${(toll / max) * 100}%` }} />}
      <span className={`h-full rounded-r-md bg-money ${toll == null ? "rounded-l-md" : ""}`} style={{ width: `${(gas / max) * 100}%` }} />
    </span>
  );
}
