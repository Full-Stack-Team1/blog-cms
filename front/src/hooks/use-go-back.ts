import { useNavigate } from "react-router-dom";

/** "뒤로": the previous page in this tab, or `fallback` when the page was opened directly. Moves inside the app (no reload). */
export function useGoBack(fallback: string) {
  const navigate = useNavigate();
  return () => (history.length > 1 ? navigate(-1) : navigate(fallback));
}
