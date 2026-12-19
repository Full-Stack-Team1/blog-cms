// Shown when a list or a page could not be read (429 and other failures, #607): the server's own sentence and [다시 시도],
// so an operator does not take a failed request for "no data".
import { Button } from "@/components/ui/button";
import { EmptyState } from "./empty-state";

export function LoadFailed({ error, onRetry, title }: { error: string | null; onRetry: () => void; title: string }) {
  return (
    <div role="alert">
      <EmptyState action={<Button onClick={onRetry} size="sm" variant="outline">다시 시도</Button>} description={error ?? "잠시 후 다시 시도해 주세요."} title={title} />
    </div>
  );
}
