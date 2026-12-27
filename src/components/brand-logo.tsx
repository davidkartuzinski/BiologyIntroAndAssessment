import { cn } from "@/lib/utils";
import { site } from "@/site/site";

/** The site's logo, including its name. The black artwork is inverted in dark mode. */
export function BrandLogo({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- small, already sized local file
    <img
      src={site.logo.src}
      alt={site.name}
      width={site.logo.width}
      height={site.logo.height}
      className={cn("w-auto shrink-0 self-start object-contain select-none dark:invert", compact ? "h-10" : "h-12", className)}
    />
  );
}
