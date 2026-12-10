// 차단된 글목록: a list that is empty until the server has it (서로이웃 신청 is settings-requests.tsx).
import { SettingsHead } from "./settings-head";

export function SettingsEmptyList({ title, empty }: { title: string; empty: string }) {
  return (
    <section className="bs-page">
      <SettingsHead title={title} />
      <p className="bs-empty">{empty}</p>
    </section>
  );
}
