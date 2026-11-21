/** Joins class names, skipping empty ones: cx("card", open && "is-open"). */
export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");
