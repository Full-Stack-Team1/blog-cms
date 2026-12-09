import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { cx } from "../lib/cx";
import { useModalLayer } from "../lib/use-modal-layer";

type HeadProps = {
  title?: React.ReactNode;
  eyebrow?: string;
  /** Name of the × button (default "닫기"). */
  closeLabel?: string;
  /** Show the word "닫기" instead of the × icon. */
  closeText?: boolean;
  dismissible: boolean;
  close: () => void;
};
function Head({ title, eyebrow, closeLabel = "닫기", closeText, dismissible, close }: HeadProps) {
  const heading = <h2>{title}</h2>;
  return (
    <div className="dialog-head">
      {eyebrow ? (
        <div>
          <span className="eyebrow">{eyebrow}</span>
          {heading}
        </div>
      ) : heading}
      {closeText ? (
        <button type="button" disabled={!dismissible} onClick={close}>{closeLabel}</button>
      ) : (
        <button type="button" aria-label={closeLabel} disabled={!dismissible} onClick={close}>
          <X />
        </button>
      )}
    </div>
  );
}

/** The "sheet" look: a plain panel, so focus, Tab and Esc come from useModalLayer (a <dialog> does them itself). */
function SheetPanel({ close, className, name, children }: { close: () => void; className: string; name?: string; children: React.ReactNode }) {
  const ref = useModalLayer<HTMLElement>(close);
  return (
    <div className="sheet-backdrop" onClick={close}>
      <section ref={ref} className={className} role="dialog" aria-modal="true" aria-label={name} onClick={(e) => e.stopPropagation()}>
        {children}
      </section>
    </div>
  );
}

/**
 * A window over the page. Two looks:
 * - "modal" (default): the browser's <dialog> (backdrop, Esc, focus kept inside), opened by `open`.
 * - "sheet": a panel on a dimmed backdrop; closes on the backdrop, × or Esc, with focus kept inside.
 * Without `title` the content brings its own header.
 */
export function Dialog({
  open, onClose, title, eyebrow, label, variant = "modal", wide, closeOnBackdrop = false, dismissible = true, closeLabel, closeText, className, children,
}: {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  eyebrow?: string;
  /** Name for screen readers when the title is not plain text. */
  label?: string;
  variant?: "modal" | "sheet";
  /** A wider sheet for long forms. */
  wide?: boolean;
  /** Clicking outside a modal closes it (sheets always do). */
  closeOnBackdrop?: boolean;
  /** False while something is saving: Esc, outside clicks and × do nothing. */
  dismissible?: boolean;
  closeLabel?: string;
  closeText?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);
  const close = () => {
    if (dismissible) onClose();
  };
  const name = label ?? (typeof title === "string" ? title : undefined);
  const head = title !== undefined && <Head title={title} eyebrow={eyebrow} closeLabel={closeLabel} closeText={closeText} dismissible={dismissible} close={close} />;
  if (variant === "sheet")
    return open ? (
      <SheetPanel close={close} className={cx("sheet-panel", wide && "wide-sheet", className)} name={name}>
        {head}
        {children}
      </SheetPanel>
    ) : null;
  return (
    <dialog
      ref={ref}
      className={className}
      aria-label={name}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (closeOnBackdrop && e.target === e.currentTarget) close();
      }}
    >
      {head}
      {children}
    </dialog>
  );
}
