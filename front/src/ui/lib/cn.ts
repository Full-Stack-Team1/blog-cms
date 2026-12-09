// Tailwind class joiner for the shadcn/ui parts (team rule 1): later classes win over earlier ones (tailwind-merge).
import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
