// Shared frame of windows over the editor (NAVER-UI 3-13·3-17·3-20·3-21): clear backdrop, white window, close top right.
import type { ReactNode } from "react";
import { X } from "lucide-react";
import { icon } from "@/ui/theme";

export function EditorPopup({ title, size = "md", onClose, children, footer }: {
  title?: string; size?: "md" | "wide" | "file"; onClose: () => void; children: ReactNode; footer?: ReactNode;
}) {
  return (
    <div className="pe-popup" role="dialog" aria-modal aria-label={title}>
      <div className="pe-popup-dim" onClick={onClose} />
      <div className={`pe-popup-box is-${size}`}>
        {title && <strong className="pe-popup-title">{title}</strong>}
        <div className="pe-popup-content">{children}</div>
        {footer && <div className="pe-popup-footer">{footer}</div>}
        <button type="button" className="pe-popup-close" aria-label="팝업 닫기" onClick={onClose}><X size={icon.xl} /></button>
      </div>
    </div>
  );
}
