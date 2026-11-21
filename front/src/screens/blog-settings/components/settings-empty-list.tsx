// 차단된 글목록 · 서로이웃 신청: lists that are empty until the server exists.
import { SettingsHead } from "./settings-head";

export function SettingsEmptyList({ title, empty }: { title: string; empty: string }) {
  return (
    <section className="bs-page">
      <SettingsHead title={title} />
      <p className="bs-empty">{empty}</p>
    </section>
  );
}
