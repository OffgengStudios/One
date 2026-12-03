import type { ReactNode } from "react";

/** Meaning, not colour: every status in the app maps to one of these tones. */
export type Tone = "neutral" | "info" | "success" | "warning" | "danger";

const TONES: Record<Tone, string> = {
  neutral: "border-border bg-white text-muted",
  info: "border-transparent bg-primary-subtle text-primary",
  success: "border-transparent bg-success-subtle text-success",
  warning: "border-transparent bg-warning-subtle text-warning-foreground",
  danger: "border-transparent bg-danger-subtle text-danger",
};

/** Text colour for a tone, for lines of text rather than badges. */
export const toneText: Record<Tone, string> = {
  neutral: "text-muted",
  info: "text-primary",
  success: "text-success",
  warning: "text-warning-foreground",
  danger: "text-danger",
};

/** Border colour for a tone, for highlighting a card that needs attention. */
export const toneBorder: Record<Tone, string> = {
  neutral: "border-border",
  info: "border-primary",
  success: "border-success",
  warning: "border-warning",
  danger: "border-danger",
};

export function StatusBadge({
  tone = "neutral",
  icon,
  title,
  size = "sm",
  className = "",
  children,
}: {
  tone?: Tone;
  icon?: ReactNode;
  title?: string;
  size?: "sm" | "md";
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 rounded border text-xs ${
        size === "md" ? "px-2 py-1" : "px-2 py-0.5"
      } ${TONES[tone]} ${className}`}
    >
      {icon}
      {children}
    </span>
  );
}
