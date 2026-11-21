import type { LucideIcon } from "lucide-react";
import { icon as iconSize } from "../theme";
import { cx } from "../lib/cx";

const VARIANT = {
  /** A plain icon button inside a box or list. */
  plain: undefined,
  /** The round button a folded map box becomes. */
  chip: "map-chip",
  /** The arrow that folds a box. */
  fold: "fold-button",
  /** A red bin that removes something. */
  danger: "icon-danger",
} as const;

/** A button that shows only an icon; `label` is what screen readers say. */
export function IconButton({
  icon: Icon, label, size = "md", variant = "plain", className, title, spinning, ...props
}: Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  icon: LucideIcon;
  label: string;
  size?: keyof typeof iconSize;
  variant?: keyof typeof VARIANT;
  /** Spins the icon while something is loading. */
  spinning?: boolean;
}) {
  return (
    <button type="button" aria-label={label} title={title} className={cx(VARIANT[variant], className)} {...props}>
      <Icon size={iconSize[size]} className={spinning ? "spinning" : undefined} />
    </button>
  );
}
