// 보통 <img>
import type { ImgHTMLAttributes } from "react";
import { cn } from "@/ui/lib/cn";

// next/image as a plain <img> for the copied Op screens (#128).
type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> & {
  fill?: boolean;
  placeholder?: string;
  priority?: boolean;
  quality?: number;
  src: string | { src: string };
  unoptimized?: boolean;
};

export default function Image({
  className,
  fill,
  placeholder: _placeholder,
  priority,
  quality: _quality,
  src,
  unoptimized: _unoptimized,
  ...rest
}: Props) {
  return (
    <img
      className={cn(fill && "absolute inset-0 size-full", className)}
      loading={priority ? "eager" : "lazy"}
      src={typeof src === "string" ? src : src.src}
      {...rest}
    />
  );
}
