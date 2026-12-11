import type { ReactNode } from "react";
import type { IconType } from "react-icons";

/** Renders inside a `<dl>`. */
export function StatTile({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: string;
  hint?: ReactNode;
  icon: IconType;
}) {
  return (
    <div className="card p-4 sm:p-5">
      <dt className="eyebrow flex items-start justify-between gap-2">
        {label}
        <Icon aria-hidden className="-mt-0.5 shrink-0 text-[1.25rem]" />
      </dt>
      <dd
        className="mt-3 font-display text-[1.875rem] leading-none font-extrabold tracking-[-0.03em] tabular-nums sm:text-[2.125rem]"
        style={{ fontStretch: "86%" }}
      >
        {value}
      </dd>
      {hint && <dd className="mt-2 text-label text-ash">{hint}</dd>}
    </div>
  );
}
