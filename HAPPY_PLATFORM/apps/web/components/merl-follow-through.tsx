"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, Plus } from "lucide-react";
import { useState } from "react";
import { api, Me } from "@/lib/api";
import { Field } from "@/lib/demand";
import { label } from "@/lib/matching";
import { Editor } from "./demand-form";
import { ConfirmDialog } from "./ui/confirm-dialog";
import { StatusBadge } from "./ui/status-badge";

type Template = {
  id: string;
  version: number;
  template_code: string;
  name: string;
  follow_up_type: string;
  anchor: "ACTUAL_START" | "CONFIRMED";
  offset_days: number;
  required_questions: string[];
  owner_role_code: string | null;
  is_active: boolean;
};
type Interval = {
  template_id: string;
  template_code: string;
  official: boolean;
  name: string;
  anchor: string;
  offset_days: number;
  due: number;
  with_outcome: number;
  working: number;
  not_working: number;
  awaiting_outcome: number;
  retention_rate: number | null;
  coverage_rate: number | null;
};
type Retention = {
  provisional: boolean;
  basis: string;
  note: string;
  as_of: string;
  intervals: Interval[];
};

const anchorText = (anchor: string) =>
  anchor === "CONFIRMED" ? "after confirmation" : "after actual start";
const percent = (value: number | null) =>
  value === null ? "-" : `${Math.round(value * 100)}%`;

export const templateFields: Field[] = [
  {
    key: "name",
    label: "Name",
    required: true,
    max: 150,
  },
  {
    key: "template_code",
    label: "Code (CAPITALS_AND_UNDERSCORES)",
    required: true,
    max: 40,
  },
  {
    key: "follow_up_type",
    label: "Follow-up type",
    required: true,
    max: 60,
  },
  {
    key: "anchor",
    label: "Counted from",
    type: "select",
    required: true,
    options: [
      { value: "ACTUAL_START", label: "Actual start date" },
      { value: "CONFIRMED", label: "Placement confirmation" },
    ],
  },
  {
    key: "offset_days",
    label: "Days after",
    type: "number",
    required: true,
    min: 0,
    max: 3650,
  },
  {
    key: "required_questions",
    label: "Required questions (one per line)",
    type: "list",
  },
  { key: "is_active", label: "Active", type: "checkbox" },
];

/** Retention at each follow-up point. The 30, 90 and 180-day points are the
 * official measure (approved 5 Dec 2026); other active templates are extra. */
export function RetentionPanel() {
  const query = useQuery({
    queryKey: ["merl", "retention"],
    queryFn: () => api<Retention>("/merl/retention"),
  });
  const data = query.data;
  return (
    <section aria-label="Retention by interval" className="mt-8">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h3 className="text-base font-semibold">Retention by interval</h3>
      </div>
      {query.error && (
        <p role="alert" className="text-sm text-danger">
          {query.error.message}
        </p>
      )}
      {data && (
        <>
          <p className="mb-3 text-xs text-muted">
            {data.basis} {data.note}
          </p>
          {data.intervals.length === 0 ? (
            <p className="border-y border-border py-5 text-sm text-muted">
              No active follow-up templates. Add one under Follow-ups to measure
              retention at that interval.
            </p>
          ) : (
            <div
              className="overflow-x-auto"
              tabIndex={0}
              role="region"
              aria-label="Retention table, scrolls sideways"
            >
              <table className="w-full min-w-[36rem] text-left text-sm">
                <thead className="text-xs text-muted">
                  <tr className="border-b border-border">
                    <th className="py-2 pr-3 font-medium">Interval</th>
                    <th className="py-2 pr-3 font-medium">Due</th>
                    <th className="py-2 pr-3 font-medium">With outcome</th>
                    <th className="py-2 pr-3 font-medium">Working</th>
                    <th className="py-2 pr-3 font-medium">Retention</th>
                    <th className="py-2 font-medium">Coverage</th>
                  </tr>
                </thead>
                <tbody>
                  {data.intervals.map((row) => (
                    <tr
                      key={row.template_id}
                      className="border-b border-border"
                    >
                      <td className="py-2 pr-3">
                        <span>{row.name}</span>
                        {row.official && (
                          <span className="ml-2">
                            <StatusBadge>Official</StatusBadge>
                          </span>
                        )}
                        <span className="block text-xs text-muted">
                          {row.offset_days} days {anchorText(row.anchor)}
                        </span>
                      </td>
                      <td className="py-2 pr-3 tabular-nums">{row.due}</td>
                      <td className="py-2 pr-3 tabular-nums">
                        {row.with_outcome}
                      </td>
                      <td className="py-2 pr-3 tabular-nums">{row.working}</td>
                      <td className="py-2 pr-3 font-semibold tabular-nums">
                        {percent(row.retention_rate)}
                      </td>
                      <td className="py-2 tabular-nums">
                        {percent(row.coverage_rate)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** Administrator-configured follow-up templates. New placements get follow-ups
 * from active templates automatically; existing ones on request. */
export function TemplatesPanel({
  user,
  onEditor,
}: {
  user: Me;
  onEditor: (editor: Editor) => void;
}) {
  const client = useQueryClient();
  const [applying, setApplying] = useState<Template | null>(null);
  const [message, setMessage] = useState("");
  const query = useQuery({
    queryKey: ["merl", "templates"],
    queryFn: () => api<{ items: Template[] }>("/follow-up-templates"),
  });
  const canConfigure = user.permissions.includes("follow_up:configure");
  const rows = query.data?.items ?? [];
  const editable = (row: Template) => ({
    template_code: row.template_code,
    name: row.name,
    follow_up_type: row.follow_up_type,
    anchor: row.anchor,
    offset_days: row.offset_days,
    required_questions: row.required_questions,
    owner_role_code: row.owner_role_code,
    is_active: row.is_active,
  });
  return (
    <section aria-label="Follow-up templates" className="mt-10">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold">Follow-up templates</h3>
          <p className="mt-1 text-xs text-muted">
            Active templates schedule follow-ups automatically when a placement
            starts or is confirmed. No cadence is set until the programme
            configures one.
          </p>
        </div>
        {canConfigure && (
          <button
            className="command"
            onClick={() =>
              onEditor({
                title: "New follow-up template",
                path: "/follow-up-templates",
                fields: templateFields,
                initial: {
                  anchor: "ACTUAL_START",
                  follow_up_type: "RETENTION_CHECK",
                  is_active: true,
                },
              })
            }
          >
            <Plus className="h-4 w-4" />
            New template
          </button>
        )}
      </div>
      {message && (
        <p role="status" className="mb-2 text-sm text-success">
          {message}
        </p>
      )}
      {query.error && (
        <p role="alert" className="text-sm text-danger">
          {query.error.message}
        </p>
      )}
      {query.isSuccess && rows.length === 0 && (
        <p className="border-y border-border py-5 text-sm text-muted">
          No follow-up templates yet.
        </p>
      )}
      {rows.map((row) => (
        <div
          key={row.id}
          className="data-row flex flex-wrap items-center justify-between gap-3"
        >
          <div className="min-w-[14rem] flex-1">
            <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
              {row.name}
              <StatusBadge tone={row.is_active ? "success" : "neutral"}>
                {row.is_active ? "Active" : "Inactive"}
              </StatusBadge>
            </p>
            <p className="mt-1 text-xs text-muted">
              {label(row.follow_up_type)} | {row.offset_days} days{" "}
              {anchorText(row.anchor)}
            </p>
          </div>
          {canConfigure && (
            <div className="flex flex-wrap gap-2">
              <button
                className="command"
                onClick={() =>
                  onEditor({
                    title: "Edit follow-up template",
                    path: `/follow-up-templates/${row.id}`,
                    method: "PATCH",
                    fields: templateFields.filter(
                      (field) => field.key !== "template_code",
                    ),
                    initial: editable(row),
                    extra: {
                      version: row.version,
                      template_code: row.template_code,
                      owner_role_code: row.owner_role_code,
                    },
                  })
                }
              >
                Edit
              </button>
              {row.is_active && (
                <button className="command" onClick={() => setApplying(row)}>
                  <CalendarPlus className="h-4 w-4" />
                  Apply to existing
                </button>
              )}
            </div>
          )}
        </div>
      ))}
      {applying && (
        <ConfirmDialog
          title="Apply template"
          confirmLabel="Schedule follow-ups"
          onClose={() => setApplying(null)}
          onConfirm={async () => {
            const result = await api<{ created: number }>(
              `/follow-up-templates/${applying.id}/apply`,
              "POST",
            );
            setApplying(null);
            setMessage(
              result.created === 1
                ? "Scheduled 1 follow-up."
                : `Scheduled ${result.created} follow-ups.`,
            );
            await client.invalidateQueries({ queryKey: ["merl"] });
          }}
        >
          Schedule &ldquo;{applying.name}&rdquo; for every placement that has
          already{" "}
          {applying.anchor === "CONFIRMED" ? "been confirmed" : "started"}.
          Placements that already have it are skipped.
        </ConfirmDialog>
      )}
    </section>
  );
}
