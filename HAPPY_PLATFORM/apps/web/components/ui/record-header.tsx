import { AlertTriangle, ArrowRight, CheckCircle2 } from "lucide-react";
import type { ReactNode } from "react";

/** The facts every operational record shows in the same place: status,
 * owner, priority, next action, due date and last activity (product
 * contract, universal UX concepts). */
export function RecordFacts({
  facts,
}: {
  facts: { label: string; value: ReactNode }[];
}) {
  return (
    <dl className="mb-5 grid grid-cols-2 gap-x-4 gap-y-4 border-y border-border py-4 sm:grid-cols-3 lg:grid-cols-4">
      {facts.map((fact) => (
        <div key={fact.label} className="min-w-0">
          <dt className="text-xs text-muted">{fact.label}</dt>
          <dd className="mt-1 break-words text-sm font-medium">{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export type Step = { label: string; onClick?: () => void };

/** What is missing and what to do next, shown before the record's details. */
export function NextStep({
  tone,
  title,
  steps = [],
  children,
}: {
  tone: "warning" | "ready" | "info";
  title: string;
  steps?: Step[];
  children?: ReactNode;
}) {
  const Icon =
    tone === "ready"
      ? CheckCircle2
      : tone === "warning"
        ? AlertTriangle
        : ArrowRight;
  return (
    <section
      aria-label="Next step"
      className={
        "mb-5 rounded-md border px-4 py-3 text-sm " +
        (tone === "warning"
          ? "border-warning bg-warning-subtle"
          : tone === "ready"
            ? "border-success bg-success-subtle"
            : "border-border bg-primary-subtle")
      }
    >
      <p className="flex items-start gap-2 font-medium">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        {title}
      </p>
      {steps.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2 pl-6">
          {steps.map((step) => (
            <li key={step.label}>
              {step.onClick ? (
                <button
                  className="rounded-md border border-border bg-white px-2 py-1 text-xs hover:border-primary hover:text-primary"
                  onClick={step.onClick}
                >
                  {step.label}
                </button>
              ) : (
                <span className="rounded-md border border-border bg-white px-2 py-1 text-xs">
                  {step.label}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {children && <div className="mt-2 pl-6">{children}</div>}
    </section>
  );
}
