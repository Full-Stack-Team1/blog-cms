// shadcn/ui toaster (team rule 1). Follows the app's light/dark switch (contexts/theme.tsx) instead of next-themes.
import type { CSSProperties } from "react";
import { CircleCheckIcon, InfoIcon, Loader2Icon, OctagonXIcon, TriangleAlertIcon } from "lucide-react";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import { useTheme } from "@/contexts/theme";

export function Toaster(props: ToasterProps) {
  const [dark] = useTheme();
  return (
    <Sonner
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={{ "--normal-bg": "var(--op-popover)", "--normal-text": "var(--op-foreground)", "--normal-border": "var(--op-border)", "--border-radius": "var(--op-radius)" } as CSSProperties}
      theme={dark ? "dark" : "light"}
      toastOptions={{ classNames: { toast: "cn-toast" } }}
      {...props}
    />
  );
}
