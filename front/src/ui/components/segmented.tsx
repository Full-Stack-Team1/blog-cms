import { cx } from "../lib/cx";

/**
 * A row of buttons where one is chosen (views, filters, modes). `tabs` reads as tabs to screen
 * readers. `className` picks the look of a place (e.g. the map's view switch); default is .segmented.
 */
export function Segmented<T extends string>({
  options, value, onChange, label, tabs, className = "segmented", children,
}: {
  options: readonly (readonly [T, React.ReactNode])[];
  value: T;
  onChange: (v: T) => void;
  label?: string;
  tabs?: boolean;
  className?: string;
  /** Extra controls at the end of the row (e.g. a fold arrow). */
  children?: React.ReactNode;
}) {
  return (
    <div className={className} role={tabs ? "tablist" : "group"} aria-label={label}>
      {options.map(([k, l]) => (
        <button
          key={k}
          type="button"
          role={tabs ? "tab" : undefined}
          aria-selected={tabs ? value === k : undefined}
          aria-pressed={tabs ? undefined : value === k}
          className={cx(value === k && "active")}
          onClick={() => onChange(k)}
        >
          {l}
        </button>
      ))}
      {children}
    </div>
  );
}
