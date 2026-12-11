/** Renders inside a `<dl>`. */
export function StatTile({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="card p-4 sm:p-5">
      <dt className="text-label font-semibold text-ash">{label}</dt>
      <dd
        className="mt-2 font-display text-[1.875rem] font-extrabold leading-none tracking-[-0.03em] sm:text-[2.125rem]"
        style={{ fontStretch: "86%" }}
      >
        {value}
      </dd>
      {hint && <dd className="mt-2 text-[0.8125rem] text-ash">{hint}</dd>}
    </div>
  );
}
