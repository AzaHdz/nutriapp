import Image from "next/image";
import { BRAND } from "@/lib/brand";

/** App icon + product name. The icon is decorative; the name carries the label. */
export function BrandLogo({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <Image src="/brand/nutriapp-icon.svg" alt="" width={size} height={size} className="shrink-0" loading="eager" />
      <span className="font-wordmark text-[1.15em] font-semibold italic leading-none tracking-[0.01em]">{BRAND.name}</span>
    </span>
  );
}
