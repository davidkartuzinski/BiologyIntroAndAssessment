import { AlertCircle, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type AlertTone = "info" | "success" | "warning" | "error";

const ALERT_STYLES: Record<AlertTone, string> = {
  info: "border-info-border border-l-info bg-info-surface text-info-foreground",
  success: "border-success-border border-l-success bg-success-surface text-success-foreground",
  warning: "border-warning-border border-l-warning bg-warning-surface text-warning-foreground",
  error: "border-error-border border-l-error bg-error-surface text-error-foreground",
};

const ALERT_ICONS: Record<AlertTone, typeof Info> = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: AlertCircle,
};

/**
 * Full-width semantic Alert box: left-accented border, soft semantic surface,
 * and icon. Visually distinct from compact Badges, "New" pills, and Toasts.
 */
export function Alert({
  tone = "info",
  role,
  title,
  children,
  className,
}: {
  tone?: AlertTone;
  role?: "status" | "alert";
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  const Icon = ALERT_ICONS[tone];
  return (
    <div
      role={role}
      className={cn(
        "flex items-start gap-3 rounded-xl border border-l-4 px-4 py-3.5 text-sm leading-relaxed",
        ALERT_STYLES[tone],
        className,
      )}
    >
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 space-y-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div>{children}</div>
      </div>
    </div>
  );
}

const TOAST_STYLES: Record<AlertTone, string> = {
  info: "border-info-border bg-surface-elevated text-info-foreground",
  success: "border-success-border bg-surface-elevated text-success-foreground",
  warning: "border-warning-border bg-surface-elevated text-warning-foreground",
  error: "border-error-border bg-error-surface text-error-foreground font-medium",
};

/**
 * Compact live feedback toast/bar (used for save/submit/action responses).
 * Elevated pill/bar with icon, clearly different from static Alerts and Badges.
 */
export function StatusToast({
  tone = "info",
  role = "status",
  children,
  className,
}: {
  tone?: AlertTone;
  role?: "status" | "alert";
  children: ReactNode;
  className?: string;
}) {
  const Icon = ALERT_ICONS[tone];
  return (
    <p
      role={role}
      className={cn(
        "inline-flex w-fit max-w-full items-center gap-2 rounded-lg border px-3.5 py-2 text-sm shadow-xs",
        TOAST_STYLES[tone],
        className,
      )}
    >
      <Icon className="size-4.5 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}
