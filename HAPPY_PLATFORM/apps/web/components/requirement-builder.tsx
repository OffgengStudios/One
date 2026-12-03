"use client";

import { useQuery } from "@tanstack/react-query";
import { LoaderCircle, Plus, Save, X } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api";
import { DemandRecord } from "@/lib/demand";
import { Dialog } from "./dialog";

/** Criteria the match scorer understands, expressed in recruiter terms. */
export type CriterionKind =
  "skill" | "location" | "readiness" | "availability" | "sector" | "employment";
type LocationLevel = "community" | "district_code" | "region_code";
type Options = {
  skills: string[];
  regions: string[];
  districts: string[];
  communities: string[];
  sectors: string[];
  employment_statuses: string[];
  readiness_statuses: string[];
  availability_statuses: string[];
};
type Draft = {
  kind: CriterionKind;
  level: LocationLevel;
  values: string[];
  matchAll: boolean;
  required: boolean;
  importance: "1" | "2" | "3";
};

const KINDS: { value: CriterionKind; label: string; hint: string }[] = [
  {
    value: "skill",
    label: "Skill",
    hint: "Skills on the participant's profile",
  },
  { value: "location", label: "Location", hint: "Where the participant lives" },
  {
    value: "readiness",
    label: "Job readiness",
    hint: "Supply readiness assessment",
  },
  {
    value: "availability",
    label: "Availability",
    hint: "Whether they can start",
  },
  { value: "sector", label: "Sector", hint: "Sector the participant works in" },
  {
    value: "employment",
    label: "Employment status",
    hint: "Current employment status",
  },
];
const LEVELS: { value: LocationLevel; label: string }[] = [
  { value: "community", label: "Town or community" },
  { value: "district_code", label: "District" },
  { value: "region_code", label: "Region" },
];
const PARTICIPANT_KEYS: Record<string, CriterionKind> = {
  readiness_status: "readiness",
  availability_status: "availability",
  sector_code: "sector",
  employment_status: "employment",
};
const IMPORTANCE: Record<Draft["importance"], string> = {
  "1": "Low",
  "2": "Normal",
  "3": "High",
};

export const humanize = (value: string) =>
  value
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/^./, (letter) => letter.toUpperCase());

function asList(value: unknown): string[] {
  const list = Array.isArray(value) ? value : [value];
  return list
    .filter((item) => typeof item === "string" && item.trim())
    .map((item) => String(item));
}

/** Read a stored requirement back into the builder, or null if it was entered raw. */
export function toDraft(row: DemandRecord): Draft | null {
  const type = String(row.criterion_type).toUpperCase();
  const key = String(row.criterion_key);
  const operator = String(row.operator);
  if (!["EQ", "IN"].includes(operator)) return null;
  const weight = Math.round(Number(row.weight));
  const base = {
    required: Boolean(row.is_required),
    importance: (["1", "2", "3"].includes(String(weight))
      ? String(weight)
      : "2") as Draft["importance"],
    level: "community" as LocationLevel,
    matchAll: false,
  };
  if (type === "SKILL" || type === "SKILLS") {
    const values = asList(row.value_json);
    return {
      ...base,
      kind: "skill",
      values: values.length ? values : [key],
      matchAll: operator === "EQ" && values.length > 1,
    };
  }
  if (type === "LOCATION" && LEVELS.some((level) => level.value === key))
    return {
      ...base,
      kind: "location",
      level: key as LocationLevel,
      values: asList(row.value_json),
    };
  if (type === "PARTICIPANT" && PARTICIPANT_KEYS[key])
    return {
      ...base,
      kind: PARTICIPANT_KEYS[key],
      values: asList(row.value_json),
    };
  return null;
}

function toPayload(draft: Draft) {
  const values = draft.values;
  const common = {
    is_required: draft.required,
    weight: Number(draft.importance),
  };
  if (draft.kind === "skill")
    return {
      ...common,
      criterion_type: "SKILL",
      criterion_key: "skill",
      operator: draft.matchAll && values.length > 1 ? "EQ" : "IN",
      value_json: values,
    };
  if (draft.kind === "location")
    return {
      ...common,
      criterion_type: "LOCATION",
      criterion_key: draft.level,
      operator: "IN",
      value_json: values,
    };
  const key = Object.entries(PARTICIPANT_KEYS).find(
    ([, kind]) => kind === draft.kind,
  )![0];
  return {
    ...common,
    criterion_type: "PARTICIPANT",
    criterion_key: key,
    operator: "IN",
    value_json: values,
  };
}

/** One plain sentence for a requirement, falling back to its raw fields. */
export function describeRequirement(row: DemandRecord): string {
  const draft = toDraft(row);
  if (!draft) {
    const value = Array.isArray(row.value_json)
      ? row.value_json.join(", ")
      : String(row.value_json);
    return `${humanize(String(row.criterion_key))} ${String(row.operator)} ${value}`;
  }
  const list = (values: string[], joiner: string) =>
    values.length <= 1
      ? (values[0] ?? "")
      : values.slice(0, -1).join(", ") + ` ${joiner} ` + values.at(-1);
  const shown = draft.values.map((value) =>
    draft.kind === "skill" || draft.kind === "location"
      ? value
      : humanize(value),
  );
  if (draft.kind === "skill")
    return draft.matchAll
      ? `Has all of: ${list(shown, "and")}`
      : `Has skill: ${list(shown, "or")}`;
  if (draft.kind === "location")
    return `Lives in ${LEVELS.find((level) => level.value === draft.level)!.label.toLowerCase()}: ${list(shown, "or")}`;
  const label = KINDS.find((kind) => kind.value === draft.kind)!.label;
  return `${label}: ${list(shown, "or")}`;
}

export function importanceLabel(row: DemandRecord): string {
  const weight = String(Math.round(Number(row.weight)));
  return IMPORTANCE[weight as Draft["importance"]] ?? `Weight ${row.weight}`;
}

function choices(kind: CriterionKind, level: LocationLevel, options?: Options) {
  if (!options) return [];
  if (kind === "skill") return options.skills;
  if (kind === "sector") return options.sectors;
  if (kind === "employment") return options.employment_statuses;
  if (kind === "readiness") return options.readiness_statuses;
  if (kind === "availability") return options.availability_statuses;
  return level === "region_code"
    ? options.regions
    : level === "district_code"
      ? options.districts
      : options.communities;
}

export function RequirementBuilder({
  createPath,
  row,
  vacancyVersion,
  nextOrder,
  onClose,
  onSaved,
  onAdvanced,
}: {
  createPath: string;
  row?: DemandRecord;
  vacancyVersion: unknown;
  nextOrder: number;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
  onAdvanced: () => void;
}) {
  const existing = row ? toDraft(row) : null;
  const [draft, setDraft] = useState<Draft>(
    existing ?? {
      kind: "skill",
      level: "community",
      values: [],
      matchAll: false,
      required: true,
      importance: "2",
    },
  );
  const [entry, setEntry] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const options = useQuery({
    queryKey: ["demand", "requirement-options"],
    queryFn: () => api<Options>("/demand/requirement-options"),
    staleTime: 60_000,
  });
  const fixedList = draft.kind === "readiness" || draft.kind === "availability";
  const available = choices(draft.kind, draft.level, options.data);
  const update = (change: Partial<Draft>) =>
    setDraft((current) => ({ ...current, ...change }));
  const addValue = (raw: string) => {
    const value = raw.trim().slice(0, 150);
    if (!value) return;
    if (
      !draft.values.some(
        (item) => item.toLowerCase() === value.toLowerCase(),
      ) &&
      draft.values.length < 100
    )
      update({ values: [...draft.values, value] });
    setEntry("");
  };
  const toggleValue = (value: string) =>
    update({
      values: draft.values.includes(value)
        ? draft.values.filter((item) => item !== value)
        : [...draft.values, value],
    });
  const kindLabel = KINDS.find((kind) => kind.value === draft.kind)!.label;
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const values = entry.trim()
      ? [...draft.values, entry.trim()]
      : draft.values;
    if (!values.length) {
      setError("Add at least one value.");
      return;
    }
    setSaving(true);
    setError("");
    const payload = toPayload({ ...draft, values });
    const summary = describeRequirement({
      ...payload,
      id: "",
    } as unknown as DemandRecord);
    try {
      await api(
        row ? `/vacancy-requirements/${row.id}` : createPath,
        row ? "PATCH" : "POST",
        {
          ...payload,
          display_order: row ? Number(row.display_order) : nextOrder,
          version: vacancyVersion,
          reason:
            reason.trim() ||
            `${row ? "Updated" : "Added"} requirement: ${summary}`.slice(
              0,
              5000,
            ),
        },
      );
      await onSaved();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not save requirement.",
      );
      setSaving(false);
    }
  };
  return (
    <Dialog
      title={row ? "Edit requirement" : "New requirement"}
      placement="action"
      onClose={onClose}
    >
      <form className="space-y-5 p-5" onSubmit={(event) => void submit(event)}>
        <fieldset>
          <legend className="field-label mb-2">
            What should candidates have?
          </legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {KINDS.map((kind) => (
              <label
                key={kind.value}
                className={`flex cursor-pointer flex-col rounded-md border p-3 text-sm ${
                  draft.kind === kind.value
                    ? "border-primary bg-primary-subtle"
                    : "border-border"
                }`}
              >
                <span className="flex items-center gap-2 font-medium">
                  <input
                    type="radio"
                    name="criterion-kind"
                    aria-label={kind.label}
                    checked={draft.kind === kind.value}
                    disabled={saving}
                    onChange={() =>
                      update({ kind: kind.value, values: [], matchAll: false })
                    }
                  />
                  {kind.label}
                </span>
                {/* Muted grey falls below 4.5:1 on the selected blue; use primary there. */}
                <span
                  className={`mt-1 text-xs ${
                    draft.kind === kind.value ? "text-primary" : "text-muted"
                  }`}
                >
                  {kind.hint}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {draft.kind === "location" && (
          <label className="field-label">
            Location level
            <select
              className="field"
              value={draft.level}
              disabled={saving}
              onChange={(event) =>
                update({
                  level: event.target.value as LocationLevel,
                  values: [],
                })
              }
            >
              {LEVELS.map((level) => (
                <option key={level.value} value={level.value}>
                  {level.label}
                </option>
              ))}
            </select>
          </label>
        )}

        {fixedList ? (
          <fieldset>
            <legend className="field-label mb-2">
              Accept participants who are
            </legend>
            <div className="flex flex-wrap gap-3">
              {available.map((value) => (
                <label key={value} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={draft.values.includes(value)}
                    aria-label={humanize(value)}
                    disabled={saving}
                    onChange={() => toggleValue(value)}
                  />
                  {humanize(value)}
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <div>
            <label className="field-label" htmlFor="requirement-value">
              {kindLabel}
              {draft.kind === "location"
                ? ` (${LEVELS.find((level) => level.value === draft.level)!.label.toLowerCase()})`
                : ""}
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="requirement-value"
                className="field"
                list="requirement-value-options"
                value={entry}
                maxLength={150}
                disabled={saving}
                placeholder={
                  available.length
                    ? "Type to search values already recorded"
                    : "Type a value"
                }
                onChange={(event) => setEntry(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addValue(entry);
                  }
                }}
              />
              <button
                type="button"
                className="command"
                disabled={saving || !entry.trim()}
                onClick={() => addValue(entry)}
              >
                <Plus className="h-4 w-4" /> Add
              </button>
            </div>
            <datalist id="requirement-value-options">
              {available
                .filter((value) => !draft.values.includes(value))
                .map((value) => (
                  <option key={value} value={value} />
                ))}
            </datalist>
            {options.isSuccess && !available.length && (
              <p className="mt-1 text-xs text-muted">
                No values recorded yet. Use the spelling staff use on
                participant profiles.
              </p>
            )}
          </div>
        )}

        {!fixedList && draft.values.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label="Chosen values">
            {draft.values.map((value) => (
              <li
                key={value}
                className="flex items-center gap-1 rounded-full bg-primary-subtle px-3 py-1 text-sm text-primary"
              >
                {draft.kind === "sector" || draft.kind === "employment"
                  ? humanize(value)
                  : value}
                <button
                  type="button"
                  className="rounded-full p-0.5 hover:bg-white"
                  aria-label={`Remove ${value}`}
                  disabled={saving}
                  onClick={() => toggleValue(value)}
                >
                  <X className="h-3 w-3" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {draft.kind === "skill" && draft.values.length > 1 && (
          <fieldset className="flex flex-wrap gap-4 text-sm">
            <legend className="field-label mb-2">Candidates need</legend>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="skill-mode"
                checked={!draft.matchAll}
                disabled={saving}
                onChange={() => update({ matchAll: false })}
              />
              Any one of these skills
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="skill-mode"
                checked={draft.matchAll}
                disabled={saving}
                onChange={() => update({ matchAll: true })}
              />
              All of these skills
            </label>
          </fieldset>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <fieldset>
            <legend className="field-label mb-2">This criterion is</legend>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="required"
                checked={draft.required}
                disabled={saving}
                onChange={() => update({ required: true })}
              />
              Required
            </label>
            <label className="mt-1 flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="required"
                checked={!draft.required}
                disabled={saving}
                onChange={() => update({ required: false })}
              />
              Preferred (nice to have)
            </label>
          </fieldset>
          <label className="field-label">
            Importance in ranking
            <select
              className="field"
              value={draft.importance}
              disabled={saving}
              onChange={(event) =>
                update({
                  importance: event.target.value as Draft["importance"],
                })
              }
            >
              {Object.entries(IMPORTANCE).map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="field-label">
          Reason for the change (optional)
          <input
            className="field"
            value={reason}
            maxLength={5000}
            disabled={saving}
            placeholder="Recorded in the vacancy history"
            onChange={(event) => setReason(event.target.value)}
          />
        </label>

        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="action-footer">
          <button
            type="button"
            className="command mr-auto"
            disabled={saving}
            onClick={onAdvanced}
          >
            Advanced
          </button>
          <button
            type="button"
            className="command"
            disabled={saving}
            onClick={onClose}
          >
            Cancel
          </button>
          <button type="submit" className="command primary" disabled={saving}>
            {saving ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Save
          </button>
        </div>
      </form>
    </Dialog>
  );
}
