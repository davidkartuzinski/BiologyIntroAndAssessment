import { cn } from "@/lib/utils";

/**
 * Lauren Studies mark: placeholder butterfly (public/logo.svg) paired with the
 * Source Serif 4 wordmark. The SVG uses currentColor and inverts cleanly in dark mode.
 */
export function BrandLogo({
  compact = false,
  hideWordmarkInCollapsedSidebar = false,
  className,
}: {
  compact?: boolean;
  hideWordmarkInCollapsedSidebar?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- static local SVG slot so public/logo.svg can be swapped directly */}
      <img
        src="/logo.svg"
        alt=""
        aria-hidden="true"
        width={compact ? 28 : 34}
        height={compact ? 28 : 34}
        className={cn(
          "shrink-0 object-contain opacity-90 dark:invert",
          compact ? "size-7" : "size-8.5",
        )}
      />
      <span
        className={cn(
          "font-heading font-semibold tracking-tight text-foreground",
          compact ? "text-lg" : "text-xl",
          hideWordmarkInCollapsedSidebar && "truncate group-data-[collapsible=icon]:hidden",
        )}
      >
        Lauren Studies
      </span>
    </span>
  );
}
