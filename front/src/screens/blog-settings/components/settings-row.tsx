// One row of a Naver admin settings table (capture 2026-11-21): label on the left, the control, and grey help text on the right.
import type { ReactNode } from "react";

export function SettingsRow({ label, help, children }: { label: string; help?: ReactNode; children: ReactNode }) {
  return (
    <div className="bs-row">
      <span className="bs-label">{label}</span>
      <div className="bs-control">{children}</div>
      {help && <p className="bs-help">{help}</p>}
    </div>
  );
}
