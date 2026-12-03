"use client";

import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  CalendarDays,
  Check,
  ChevronRight,
  Clock,
  Phone,
  TriangleAlert,
  Columns3,
  List,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  UserRoundCheck,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { all, api, Me, time } from "@/lib/api";
import { DemandRecord, Field } from "@/lib/demand";
import {
  Candidate,
  candidateFields,
  Interview,
  interviewFields,
  label,
  Option,
  screeningFields,
  stages,
  Suggestion,
  SuggestionPage,
} from "@/lib/matching";
import { DemandForm, Editor } from "./demand-form";
import { SavedViews, ViewFilters } from "./saved-views";
import { Dialog } from "./dialog";

type History = {
  id: string;
  from_status: string | null;
  to_status: string;
  reason: string | null;
  occurred_at: string;
};
type Dashboard = {
  metrics: { label: string; value: number; status: string }[];
  submission_conversion: {
    numerator: number;
    denominator: number;
    rate: number | null;
  };
  interview_conversion: {
    numerator: number | null;
    denominator: number;
    rate: number | null;
  };
};
type Screening = {
  id: string;
  result: string;
  participant_interested: boolean;
  availability_confirmed: boolean;
  notes: string | null;
  created_at: string;
};
type Decision = {
  id: string;
  decision: string;
  reason: string;
  created_at: string;
};
type InterviewHistory = {
  id: string;
  from_status: string | null;
  to_status: string;
  scheduled_at: string;
  reason: string | null;
  occurred_at: string;
};

function Feedback({
  pending,
  error,
}: {
  pending: boolean;
  error: Error | null;
}) {
  if (pending)
    return (
      <p role="status" className="py-6 text-sm text-muted">
        Loading matching records...
      </p>
    );
  if (error)
    return (
      <p role="alert" className="py-4 text-sm text-red-700">
        {error.message}
      </p>
    );
  return null;
}

function Refresh({ action }: { action: () => void }) {
  return (
    <button
      className="icon-button"
      title="Refresh"
      aria-label="Refresh"
      onClick={action}
    >
      <RefreshCw className="h-4 w-4" />
    </button>
  );
}

export function MatchingWorkspace({ view, user }: { view: string; user: Me }) {
  const client = useQueryClient();
  const [screen, setScreen] = useState(view);
  const [selected, setSelected] = useState<string | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [pipelineStatus, setPipelineStatus] = useState("");
  const owners = useQuery({
    queryKey: ["matching", "owners"],
    queryFn: () => api<Option[]>("/matching/owners"),
  });
  async function saved(row: Record<string, unknown>) {
    await client.invalidateQueries({ queryKey: ["matching"] });
    setEditor(null);
    if (row.id && editor?.path === "/candidate-vacancies")
      setSelected(String(row.id));
  }
  return (
    <div className="min-w-0">
      {selected && (
        <Dialog
          title="Candidate"
          placement="action"
          wide
          onClose={() => setSelected(null)}
        >
          <div className="p-5">
            <CandidateDetail
              id={selected}
              user={user}
              owners={owners.data ?? []}
              onBack={() => setSelected(null)}
              onEditor={setEditor}
              onOpen={setSelected}
              inPanel
            />
          </div>
        </Dialog>
      )}
      {screen === "dashboard" ? (
        <MatchingDashboard
          onOpen={(status) => {
            setPipelineStatus(status);
            setScreen("pipeline");
          }}
        />
      ) : screen === "interviews" ? (
        <InterviewDay
          user={user}
          onCandidate={setSelected}
          onEditor={setEditor}
        />
      ) : screen === "work" ? (
        <MyMatchingWork onOpen={setSelected} />
      ) : (
        <Pipeline
          user={user}
          initialStatus={pipelineStatus}
          owners={owners.data ?? []}
          onOpen={setSelected}
          onEditor={setEditor}
        />
      )}
      {editor?.path && (
        <DemandForm
          editor={editor}
          onClose={() => setEditor(null)}
          onSaved={saved}
          onReview={async () => {
            await client.invalidateQueries({ queryKey: ["matching"] });
            setEditor(null);
          }}
        />
      )}
    </div>
  );
}

function MatchingDashboard({ onOpen }: { onOpen: (status: string) => void }) {
  const query = useQuery({
    queryKey: ["matching", "dashboard"],
    queryFn: () => api<Dashboard>("/matching/dashboard"),
  });
  return (
    <>
      <div className="mb-6 flex items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">Matching Dashboard</h2>
        <Refresh action={() => void query.refetch()} />
      </div>
      <Feedback pending={query.isPending} error={query.error} />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {query.data?.metrics.map((metric) => (
          <button
            key={metric.status}
            className="metric-card text-left"
            onClick={() => onOpen(metric.status)}
          >
            <span className="block text-sm text-muted">{metric.label}</span>
            <strong className="mt-3 block text-2xl font-semibold">
              {metric.value}
            </strong>
            <ChevronRight className="mt-2 h-4 w-4 text-muted" />
          </button>
        ))}
      </div>
      {query.data && (
        <div className="mt-8 grid gap-6 border-y border-border py-5 sm:grid-cols-2">
          {[
            {
              name: "Qualified to submitted",
              value: query.data.submission_conversion,
            },
            {
              name: "Submitted to interviewed",
              value: query.data.interview_conversion,
            },
          ].map((item) => (
            <div key={item.name}>
              <p className="text-sm text-muted">{item.name}</p>
              <p className="mt-2 text-xl font-semibold">
                {item.value.rate === null
                  ? "Not available"
                  : item.value.rate + "%"}
              </p>
              <p className="mt-1 text-xs text-muted">
                {item.value.numerator ?? 0} of {item.value.denominator}
              </p>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function Pipeline({
  user,
  initialStatus,
  owners,
  onOpen,
  onEditor,
}: {
  user: Me;
  initialStatus: string;
  owners: Option[];
  onOpen: (id: string) => void;
  onEditor: (value: Editor) => void;
}) {
  const [mode, setMode] = useState<"pipeline" | "table">("pipeline");
  const [status, setStatus] = useState(initialStatus);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkTarget, setBulkTarget] = useState("");
  const [bulkReason, setBulkReason] = useState("");
  const [bulkError, setBulkError] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [mineOnly, setMineOnly] = useState(false);
  const client = useQueryClient();
  const canEdit = user.permissions.includes("candidate_pipeline:edit");
  useEffect(() => setStatus(initialStatus), [initialStatus]);
  const query = useQuery({
    queryKey: ["matching", "pipeline", status, search, mineOnly],
    queryFn: () => {
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      if (search) params.set("q", search);
      if (mineOnly) params.set("owner_id", user.id);
      const suffix = params.size ? "?" + params : "";
      return all<Candidate>("/candidate-vacancies" + suffix);
    },
  });
  const participants = useQuery({
    queryKey: ["matching", "participants"],
    queryFn: () => all<DemandRecord>("/participants"),
    enabled: canEdit,
  });
  const vacancies = useQuery({
    queryKey: ["matching", "vacancies"],
    queryFn: () => all<DemandRecord>("/vacancies?status=ACTIVE"),
    enabled: canEdit,
  });
  const selectedRows = (query.data ?? []).filter((row) =>
    selected.includes(row.id),
  );
  const bulkTargets = selectedRows.length
    ? selectedRows[0].allowed_transitions.filter((target) =>
        selectedRows.every((row) => row.allowed_transitions.includes(target)),
      )
    : [];
  const toggle = (id: string) =>
    setSelected((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : current.length < 25
          ? [...current, id]
          : current,
    );
  const runBulk = async () => {
    if (!bulkTarget || !selectedRows.length) return;
    setBulkBusy(true);
    setBulkError("");
    try {
      await api("/candidate-vacancies/bulk-transition", "POST", {
        candidates: selectedRows.map((row) => ({
          id: row.id,
          version: row.version,
        })),
        to_status: bulkTarget,
        reason: bulkReason || null,
      });
      setSelected([]);
      setBulkTarget("");
      setBulkReason("");
      await client.invalidateQueries({ queryKey: ["matching"] });
    } catch (error) {
      setBulkError(
        error instanceof Error ? error.message : "Bulk update failed.",
      );
    } finally {
      setBulkBusy(false);
    }
  };
  const create = () =>
    onEditor({
      title: "Add candidate to vacancy",
      path: "/candidate-vacancies",
      fields: [
        {
          key: "participant_id",
          label: "Participant",
          type: "select",
          required: true,
          options: (participants.data ?? []).map((row) => ({
            value: row.id,
            label: String(row.full_name ?? row.participant_code),
          })),
        },
        {
          key: "vacancy_id",
          label: "Vacancy",
          type: "select",
          required: true,
          options: (vacancies.data ?? []).map((row) => ({
            value: row.id,
            label: String(row.title) + " | " + String(row.organization_name),
          })),
        },
        ...candidateFields(owners),
      ],
      initial: { owner_id: user.id, priority: "NORMAL" },
    });
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">Candidate Pipeline</h2>
        <div className="flex gap-2">
          <Refresh action={() => void query.refetch()} />
          {canEdit && (
            <button
              className="command"
              aria-expanded={suggesting}
              onClick={() => setSuggesting((value) => !value)}
            >
              <Sparkles className="h-4 w-4" /> Suggest candidates
            </button>
          )}
          {canEdit && (
            <button
              className="command primary"
              disabled={participants.isPending || vacancies.isPending}
              onClick={create}
            >
              <Plus className="h-4 w-4" /> Add candidate
            </button>
          )}
        </div>
      </div>
      <div className="mb-3">
        <SavedViews
          listKey="pipeline"
          current={{ q: search, status, mine: mineOnly }}
          onApply={(view: ViewFilters) => {
            setSearch(String(view.q ?? ""));
            setStatus(String(view.status ?? ""));
            setMineOnly(Boolean(view.mine));
          }}
        />
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={mineOnly}
            onChange={(event) => setMineOnly(event.target.checked)}
          />
          Assigned to me
        </label>
        <label className="relative min-w-0 flex-1 sm:max-w-sm">
          <span className="sr-only">Search candidates</span>
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted" />
          <input
            className="field pl-9"
            value={search}
            maxLength={200}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <select
          className="field max-w-56"
          aria-label="Stage filter"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="">All stages</option>
          {stages.map((item) => (
            <option key={item} value={item}>
              {label(item)}
            </option>
          ))}
        </select>
        <div
          className="flex rounded-md border border-border bg-white p-1"
          aria-label="Pipeline view"
        >
          <button
            className={`icon-button ${mode === "pipeline" ? "bg-primary-soft text-primary" : ""}`}
            title="Pipeline view"
            aria-label="Pipeline view"
            onClick={() => setMode("pipeline")}
          >
            <Columns3 className="h-4 w-4" />
          </button>
          <button
            className={`icon-button ${mode === "table" ? "bg-primary-soft text-primary" : ""}`}
            title="List view"
            aria-label="List view"
            onClick={() => setMode("table")}
          >
            <List className="h-4 w-4" />
          </button>
        </div>
      </div>
      {suggesting && (
        <SuggestedCandidates
          user={user}
          vacancies={vacancies.data ?? []}
          onClose={() => setSuggesting(false)}
          onOpen={onOpen}
        />
      )}
      <Feedback pending={query.isPending} error={query.error} />
      {canEdit && selected.length > 0 && (
        <div className="mb-4 flex flex-wrap items-end gap-3 border-y border-border bg-white py-3">
          <label className="min-w-48 flex-1 text-xs text-muted">
            Move {selected.length} selected
            <select
              className="field mt-1"
              aria-label="Bulk destination"
              value={bulkTarget}
              onChange={(event) => setBulkTarget(event.target.value)}
            >
              <option value="">Choose stage</option>
              {bulkTargets.map((target) => (
                <option key={target} value={target}>
                  {label(target)}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-48 flex-1 text-xs text-muted">
            Reason
            <input
              className="field mt-1"
              value={bulkReason}
              maxLength={5000}
              onChange={(event) => setBulkReason(event.target.value)}
            />
          </label>
          <button
            className="command primary"
            disabled={!bulkTarget || bulkBusy}
            onClick={() => void runBulk()}
          >
            Apply
          </button>
          <button
            className="icon-button"
            aria-label="Clear selection"
            title="Clear selection"
            onClick={() => setSelected([])}
          >
            <X className="h-4 w-4" />
          </button>
          {bulkError && (
            <p className="w-full text-sm text-red-700">{bulkError}</p>
          )}
        </div>
      )}
      {mode === "pipeline" && !status ? (
        <div
          className="matching-board hidden gap-3 overflow-x-auto pb-3 md:grid"
          style={{
            gridTemplateColumns: `repeat(${stages.length}, minmax(240px, 1fr))`,
          }}
        >
          {stages.map((stage) => (
            <StageColumn
              key={stage}
              stage={stage}
              rows={(query.data ?? []).filter((row) => row.status === stage)}
              onOpen={onOpen}
            />
          ))}
        </div>
      ) : (
        <CandidateRows
          rows={query.data ?? []}
          onOpen={onOpen}
          selected={selected}
          onToggle={canEdit ? toggle : undefined}
        />
      )}
      {mode === "pipeline" && !status && (
        <div className="md:hidden">
          <CandidateRows
            rows={query.data ?? []}
            onOpen={onOpen}
            selected={selected}
            onToggle={canEdit ? toggle : undefined}
          />
        </div>
      )}
    </>
  );
}

const confidenceTone: Record<Suggestion["confidence"], string> = {
  HIGH: "bg-green-50 text-green-800",
  MEDIUM: "bg-amber-50 text-amber-800",
  LOW: "bg-slate-100 text-slate-700",
};

function SuggestedCandidates({
  user,
  vacancies,
  onClose,
  onOpen,
}: {
  user: Me;
  vacancies: DemandRecord[];
  onClose: () => void;
  onOpen: (id: string) => void;
}) {
  const client = useQueryClient();
  const [vacancyId, setVacancyId] = useState("");
  const [adding, setAdding] = useState<string | null>(null);
  const [added, setAdded] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const query = useInfiniteQuery({
    queryKey: ["matching", "suggestions", vacancyId],
    enabled: Boolean(vacancyId),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      api<SuggestionPage>(
        `/vacancies/${vacancyId}/match-suggestions?limit=10` +
          (pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ""),
        "POST",
        {},
      ),
    getNextPageParam: (last) => last.next_cursor,
  });
  const rows = query.data?.pages.flatMap((page) => page.items) ?? [];
  // The latest page no longer counts people added from this list; they stay shown.
  const total =
    (query.data?.pages.at(-1)?.total ?? 0) + Object.keys(added).length;
  const add = async (row: Suggestion) => {
    setAdding(row.participant_id);
    setError("");
    try {
      const created = await api<{ id: string }>(
        "/candidate-vacancies",
        "POST",
        {
          participant_id: row.participant_id,
          vacancy_id: vacancyId,
          owner_id: user.id,
          priority: "NORMAL",
          next_action: "Review suggested match",
        },
      );
      setAdded((current) => ({ ...current, [row.participant_id]: created.id }));
      await client.invalidateQueries({ queryKey: ["matching", "pipeline"] });
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Could not add candidate.",
      );
    } finally {
      setAdding(null);
    }
  };
  return (
    <section
      aria-label="Suggested candidates"
      className="mb-5 rounded-md border border-border bg-white p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">Suggested candidates</h3>
          <p className="text-xs text-muted">
            Ranked by required criteria met, then match strength. Advisory only:
            review each person before adding them.
          </p>
        </div>
        <button
          className="icon-button"
          aria-label="Close suggestions"
          title="Close suggestions"
          onClick={onClose}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <select
        className="field mb-3 sm:max-w-md"
        aria-label="Vacancy to match"
        value={vacancyId}
        onChange={(event) => {
          setVacancyId(event.target.value);
          setAdded({});
          setError("");
        }}
      >
        <option value="">Choose an active vacancy</option>
        {vacancies.map((row) => (
          <option key={row.id} value={row.id}>
            {String(row.title)} | {String(row.organization_name)}
          </option>
        ))}
      </select>
      {vacancyId && <Feedback pending={query.isPending} error={query.error} />}
      {error && (
        <p role="alert" className="mb-2 text-sm text-red-700">
          {error}
        </p>
      )}
      {vacancyId && query.isSuccess && !rows.length && (
        <p className="py-4 text-sm text-muted">
          No eligible participants for this vacancy.
        </p>
      )}
      {rows.length > 0 && (
        <p className="mb-2 text-xs text-muted">
          Showing {rows.length} of {total} eligible participants
        </p>
      )}
      <ol className="divide-y divide-border">
        {rows.map((row, index) => (
          <li
            key={row.participant_id}
            className="flex flex-wrap items-start gap-3 py-3"
          >
            <span className="w-6 pt-1 text-right text-xs text-muted">
              {index + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                {row.participant_name}
                <span className="text-xs font-normal text-muted">
                  {row.participant_code}
                </span>
              </p>
              <p className="mt-1 flex flex-wrap gap-2 text-xs">
                <span
                  className={`rounded px-2 py-0.5 ${
                    row.meets_required_criteria
                      ? "bg-green-50 text-green-800"
                      : "bg-red-50 text-red-800"
                  }`}
                >
                  {row.meets_required_criteria
                    ? "Meets required criteria"
                    : "Missing a required criterion"}
                </span>
                <span
                  className={`rounded px-2 py-0.5 ${confidenceTone[row.confidence]}`}
                >
                  {label(row.confidence)} confidence
                </span>
                <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-700">
                  {label(row.readiness_status)} /{" "}
                  {label(row.availability_status)}
                </span>
              </p>
              {(row.positive_reasons.length > 0 ||
                row.potential_gaps.length > 0) && (
                <ul className="mt-2 space-y-0.5 text-xs">
                  {row.positive_reasons.map((reason) => (
                    <li key={reason} className="text-green-800">
                      <Check className="mr-1 inline h-3 w-3" />
                      {reason}
                    </li>
                  ))}
                  {row.potential_gaps.map((gap) => (
                    <li key={gap} className="text-amber-800">
                      <X className="mr-1 inline h-3 w-3" />
                      {gap}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="flex items-center gap-3">
              <span
                className="text-lg font-semibold tabular-nums"
                aria-label="Match strength"
              >
                {row.match_strength === null ? "-" : `${row.match_strength}%`}
              </span>
              {added[row.participant_id] ? (
                <button
                  className="command"
                  onClick={() => onOpen(added[row.participant_id])}
                >
                  <UserRoundCheck className="h-4 w-4" /> Added
                </button>
              ) : (
                <button
                  className="command primary"
                  disabled={adding !== null}
                  onClick={() => void add(row)}
                >
                  <Plus className="h-4 w-4" />
                  {adding === row.participant_id
                    ? "Adding..."
                    : "Add to pipeline"}
                </button>
              )}
            </div>
          </li>
        ))}
      </ol>
      {query.hasNextPage && (
        <button
          className="command mt-3"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? "Loading..." : "Load more"}
        </button>
      )}
    </section>
  );
}

function StageColumn({
  stage,
  rows,
  onOpen,
}: {
  stage: string;
  rows: Candidate[];
  onOpen: (id: string) => void;
}) {
  const average = rows.length
    ? Math.round(
        rows.reduce((total, row) => total + (row.days_in_stage ?? 0), 0) /
          rows.length,
      )
    : null;
  const stale = rows.filter((row) => row.stale).length;
  return (
    <section className="min-w-0" aria-label={label(stage)}>
      <h3 className="sticky top-0 border-b border-border bg-background px-1 pb-3 text-sm font-semibold">
        {label(stage)} <span className="ml-1 text-muted">{rows.length}</span>
        {rows.length > 0 && (
          <span className="mt-1 flex gap-2 text-xs font-normal text-muted">
            <span title="Average days in this stage">avg {average}d</span>
            {stale > 0 && (
              <span className="text-amber-700">{stale} need attention</span>
            )}
          </span>
        )}
      </h3>
      <div className="space-y-2 pt-3">
        {rows.map((row) => (
          <CandidateCard key={row.id} row={row} onOpen={onOpen} />
        ))}
      </div>
    </section>
  );
}

function scoreTone(row: Candidate) {
  if (row.match_score === null) return "bg-slate-100 text-slate-700";
  if (!row.meets_required_criteria) return "bg-red-50 text-red-800";
  return row.match_score >= 75
    ? "bg-green-50 text-green-800"
    : "bg-amber-50 text-amber-800";
}

function CandidateCard({
  row,
  onOpen,
}: {
  row: Candidate;
  onOpen: (id: string) => void;
}) {
  return (
    <button
      className={`w-full rounded-md border bg-white p-3 text-left transition hover:border-primary hover:shadow-sm ${
        row.stale ? "border-amber-400" : "border-border"
      }`}
      onClick={() => onOpen(row.id)}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="block min-w-0 break-words text-sm font-semibold">
          {row.participant_name}
        </span>
        {row.match_score !== null && (
          <span
            className={`shrink-0 rounded px-1.5 py-0.5 text-xs font-semibold tabular-nums ${scoreTone(row)}`}
            title={
              row.meets_required_criteria
                ? "Advisory match score"
                : "Advisory match score: a required criterion is missing"
            }
          >
            {row.match_score}%
          </span>
        )}
      </span>
      <span className="mt-1 block break-words text-xs text-muted">
        {row.vacancy_title} | {row.organization_name}
      </span>
      {row.stale && (
        <span className="mt-2 flex items-center gap-1 text-xs text-amber-800">
          <TriangleAlert className="h-3 w-3" aria-hidden="true" />
          {row.stale_reason}
        </span>
      )}
      <span className="mt-3 flex justify-between gap-2 text-xs text-muted">
        <span className="flex items-center gap-1" title="Days in this stage">
          <Clock className="h-3 w-3" aria-hidden="true" />
          {row.days_in_stage}d
          {row.priority !== "NORMAL" && <> | {label(row.priority)}</>}
        </span>
        <span className="truncate">{row.owner_name ?? "Unassigned"}</span>
      </span>
    </button>
  );
}

function CandidateRows({
  rows,
  onOpen,
  selected = [],
  onToggle,
}: {
  rows: Candidate[];
  onOpen: (id: string) => void;
  selected?: string[];
  onToggle?: (id: string) => void;
}) {
  return (
    <div className="border-t border-border">
      {rows.map((row) => (
        <div key={row.id} className="data-row flex items-start gap-3">
          {onToggle && (
            <input
              type="checkbox"
              className="mt-1 h-4 w-4"
              aria-label={`Select ${row.participant_name}`}
              checked={selected.includes(row.id)}
              onChange={() => onToggle(row.id)}
            />
          )}
          <button
            className="flex min-w-0 flex-1 items-start justify-between gap-4 text-left"
            onClick={() => onOpen(row.id)}
          >
            <span className="min-w-0">
              <span className="block text-sm font-semibold">
                {row.participant_name}
              </span>
              <span className="mt-1 block break-words text-xs text-muted">
                {row.vacancy_title} | {row.organization_name}
              </span>
            </span>
            <span className="shrink-0 text-right text-xs text-muted">
              {label(row.status)}
              <span className="mt-1 block">
                {row.match_score !== null && <>{row.match_score}% | </>}
                {row.days_in_stage}d in stage
              </span>
              {row.stale && (
                <span className="mt-1 block text-amber-800">
                  {row.stale_reason}
                </span>
              )}
            </span>
          </button>
        </div>
      ))}
      {!rows.length && (
        <p className="border-b border-border py-10 text-sm text-muted">
          No candidates found
        </p>
      )}
    </div>
  );
}

function MyMatchingWork({ onOpen }: { onOpen: (id: string) => void }) {
  const query = useQuery({
    queryKey: ["matching", "work"],
    queryFn: () =>
      all<Candidate & { due_state: string; recently_assigned: boolean }>(
        "/matching/my-work",
      ),
  });
  return (
    <>
      <div className="mb-6 flex items-center justify-between">
        <h2 className="text-xl font-semibold">My Work</h2>
        <Refresh action={() => void query.refetch()} />
      </div>
      <Feedback pending={query.isPending} error={query.error} />
      {[
        "OVERDUE",
        "DUE_TODAY",
        "UPCOMING",
        "HIGH_PRIORITY",
        "RECENTLY_ASSIGNED",
      ].map((bucket) => (
        <section key={bucket} className="mb-7">
          <h3 className="border-b border-border pb-3 text-sm font-semibold">
            {label(bucket)}
          </h3>
          <CandidateRows
            rows={(query.data ?? []).filter((row) =>
              bucket === "HIGH_PRIORITY"
                ? ["HIGH", "URGENT"].includes(row.priority)
                : bucket === "RECENTLY_ASSIGNED"
                  ? row.recently_assigned
                  : row.due_state === bucket,
            )}
            onOpen={onOpen}
          />
        </section>
      ))}
    </>
  );
}

function CandidateDetail({
  id,
  user,
  owners,
  onBack,
  onEditor,
  onOpen,
  inPanel = false,
}: {
  id: string;
  user: Me;
  owners: Option[];
  onBack: () => void;
  onEditor: (value: Editor) => void;
  onOpen?: (id: string) => void;
  inPanel?: boolean;
}) {
  const query = useQuery({
    queryKey: ["matching", "candidate", id],
    queryFn: () => api<Candidate>(`/candidate-vacancies/${id}`),
  });
  const history = useQuery({
    queryKey: ["matching", "history", id],
    queryFn: () => all<History>(`/candidate-vacancies/${id}/history`),
  });
  const screenings = useQuery({
    queryKey: ["matching", "screenings", id],
    queryFn: () => all<Screening>(`/candidate-vacancies/${id}/screenings`),
  });
  const decisions = useQuery({
    queryKey: ["matching", "decisions", id],
    queryFn: () =>
      all<Decision>(`/candidate-vacancies/${id}/employer-decisions`),
  });
  const row = query.data;
  const others = useQuery({
    queryKey: ["matching", "participant-pipelines", row?.participant_id],
    queryFn: () =>
      all<Candidate>(
        `/candidate-vacancies?participant_id=${row?.participant_id}`,
      ),
    enabled: Boolean(row?.participant_id),
  });
  const otherRows = (others.data ?? []).filter((item) => item.id !== id);
  const person = row?.participant ?? {};
  const canEdit = user.permissions.includes("candidate_pipeline:edit");
  const canInterviewView = user.permissions.includes("interview:view");
  const canInterviewEdit =
    canEdit && user.permissions.includes("interview:edit");
  const interviews = useQuery({
    queryKey: ["matching", "candidate-interviews", id],
    queryFn: () => all<Interview>(`/interviews?candidate_vacancy_id=${id}`),
    enabled: canInterviewView,
  });
  const action = (
    title: string,
    path: string,
    fields: Field[],
    initial: Record<string, unknown> = {},
    extra: Record<string, unknown> = {},
    method?: string,
  ) =>
    row &&
    onEditor({
      title,
      path,
      fields,
      initial,
      extra: { version: row.version, ...extra },
      method,
    });
  return (
    <>
      {!inPanel && (
        <button className="command mb-5" onClick={onBack}>
          Back to pipeline
        </button>
      )}
      <Feedback pending={query.isPending} error={query.error} />
      {row && (
        <>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm text-muted">{row.participant_code}</p>
              <h2 className="mt-1 text-xl font-semibold">
                {row.participant_name}
              </h2>
              <p className="mt-2 text-sm text-muted">
                {row.vacancy_title} | {row.organization_name}
              </p>
            </div>
            <span className="rounded border border-border bg-white px-2 py-1 text-xs">
              {label(row.status)}
            </span>
          </div>
          {canEdit && (
            <div className="my-6 flex flex-wrap gap-2">
              <button
                className="command"
                onClick={() =>
                  action(
                    "Update candidate",
                    `/candidate-vacancies/${id}`,
                    candidateFields(owners),
                    row as unknown as Record<string, unknown>,
                    { reason: "Recruiter update" },
                    "PATCH",
                  )
                }
              >
                Update
              </button>
              {row.status === "PRE_SCREEN" && (
                <button
                  className="command primary"
                  onClick={() =>
                    action(
                      "Record pre-screen",
                      `/candidate-vacancies/${id}/pre-screen`,
                      screeningFields,
                      {
                        result: "QUALIFIED",
                        participant_interested: true,
                        availability_confirmed: true,
                      },
                    )
                  }
                >
                  Pre-screen
                </button>
              )}
              {row.status === "QUALIFIED" && (
                <button
                  className="command primary"
                  onClick={() =>
                    action(
                      "Submit to employer",
                      `/candidate-vacancies/${id}/submit`,
                      [],
                      {},
                      {},
                    )
                  }
                >
                  Submit
                </button>
              )}
              {canInterviewEdit &&
                ["SUBMITTED", "INTERVIEW", "EMPLOYER_DECISION"].includes(
                  row.status,
                ) && (
                  <button
                    className="command"
                    onClick={() =>
                      onEditor({
                        title: "Schedule interview",
                        path: "/interviews",
                        fields: interviewFields,
                        extra: {
                          candidate_vacancy_id: id,
                          candidate_version: row.version,
                        },
                      })
                    }
                  >
                    <CalendarDays className="h-4 w-4" />
                    Schedule
                  </button>
                )}
              {row.status === "EMPLOYER_DECISION" && (
                <button
                  className="command primary"
                  onClick={() =>
                    action(
                      "Employer decision",
                      `/candidate-vacancies/${id}/employer-decision`,
                      [
                        {
                          key: "decision",
                          label: "Decision",
                          type: "select",
                          required: true,
                          options: ["SELECTED", "REJECTED", "PENDING"].map(
                            (value) => ({ value, label: label(value) }),
                          ),
                        },
                        {
                          key: "reason",
                          label: "Decision reason",
                          type: "textarea",
                          required: true,
                          max: 5000,
                        },
                      ],
                      { decision: "PENDING" },
                    )
                  }
                >
                  <UserRoundCheck className="h-4 w-4" />
                  Decision
                </button>
              )}
              {row.allowed_transitions.map((target) => (
                <button
                  key={target}
                  className="command"
                  onClick={() =>
                    action(
                      label(target),
                      `/candidate-vacancies/${id}/transition`,
                      target.includes("DECLINED") ||
                        [
                          "REJECTED",
                          "WITHDRAWN",
                          "UNREACHABLE",
                          "NOT_INTERESTED",
                          "EMPLOYER_CANCELLED",
                        ].includes(target)
                        ? [
                            {
                              key: "reason",
                              label: "Reason",
                              type: "textarea",
                              required: true,
                              max: 5000,
                            },
                          ]
                        : [],
                      {},
                      { to_status: target },
                    )
                  }
                >
                  {label(target)}
                </button>
              ))}
            </div>
          )}
          <div className="mb-5 flex flex-wrap gap-2 text-xs">
            {row.match_score !== null && (
              <span
                className={`rounded px-2 py-1 font-semibold ${scoreTone(row)}`}
              >
                {row.match_score}% match
                {row.meets_required_criteria
                  ? ""
                  : " (missing a required criterion)"}
              </span>
            )}
            <span className="rounded bg-slate-100 px-2 py-1 text-slate-700">
              {row.days_in_stage} days in {label(row.status).toLowerCase()}
            </span>
            {row.stale && (
              <span className="flex items-center gap-1 rounded bg-amber-50 px-2 py-1 text-amber-800">
                <TriangleAlert className="h-3 w-3" aria-hidden="true" />
                {row.stale_reason}
              </span>
            )}
          </div>
          <dl className="mb-5 grid gap-5 sm:grid-cols-3">
            <div>
              <dt className="text-xs text-muted">Phone</dt>
              <dd className="mt-1 text-sm">
                {person.phone_raw ? (
                  <a
                    className="flex items-center gap-1 text-primary hover:underline"
                    href={
                      "tel:" +
                      String(person.phone_normalized ?? person.phone_raw)
                    }
                  >
                    <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                    {String(person.phone_raw)}
                  </a>
                ) : (
                  "Not recorded"
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Lives in</dt>
              <dd className="mt-1 text-sm">
                {String(
                  person.community ?? person.district_code ?? "Not recorded",
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Readiness</dt>
              <dd className="mt-1 text-sm">
                {person.readiness_status
                  ? `${label(String(person.readiness_status))} | ${label(
                      String(person.availability_status ?? "UNKNOWN"),
                    )}`
                  : "Not recorded"}
              </dd>
            </div>
          </dl>
          <dl className="grid gap-5 border-y border-border py-5 sm:grid-cols-3">
            <div>
              <dt className="text-xs text-muted">Owner</dt>
              <dd className="mt-1 text-sm">{row.owner_name ?? "Unassigned"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Onboarding</dt>
              <dd className="mt-1 text-sm">{label(row.onboarding_status)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Next action</dt>
              <dd className="mt-1 text-sm">
                {row.next_action ?? "Not recorded"}
              </dd>
            </div>
          </dl>
          <section className="mt-8">
            <h3 className="mb-3 text-base font-semibold">
              Other vacancies{" "}
              <span className="text-sm font-normal text-muted">
                {otherRows.length}
              </span>
            </h3>
            {otherRows.map((item) => (
              <button
                key={item.id}
                className="data-row flex w-full items-center justify-between gap-4 text-left hover:text-primary"
                onClick={() => onOpen?.(item.id)}
                disabled={!onOpen}
              >
                <span className="min-w-0 text-sm">
                  {item.vacancy_title}
                  <span className="block text-xs text-muted">
                    {item.organization_name}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-muted">
                  {label(item.status)}
                </span>
              </button>
            ))}
            {others.isSuccess && !otherRows.length && (
              <p className="border-b border-border py-4 text-sm text-muted">
                Not in any other pipeline
              </p>
            )}
          </section>
          <section className="mt-8">
            <h3 className="mb-3 text-base font-semibold">Recorded evidence</h3>
            <Feedback
              pending={screenings.isPending || decisions.isPending}
              error={screenings.error ?? decisions.error}
            />
            {screenings.data?.map((item) => (
              <div key={item.id} className="data-row">
                <p className="text-sm font-semibold">
                  Pre-screen: {label(item.result)}
                </p>
                <p className="mt-1 text-xs text-muted">
                  Interest{" "}
                  {item.participant_interested ? "confirmed" : "not confirmed"}{" "}
                  | Availability{" "}
                  {item.availability_confirmed ? "confirmed" : "not confirmed"}{" "}
                  | {time(item.created_at)}
                </p>
                {item.notes && <p className="mt-2 text-sm">{item.notes}</p>}
              </div>
            ))}
            {decisions.data?.map((item) => (
              <div key={item.id} className="data-row">
                <p className="text-sm font-semibold">
                  Employer decision: {label(item.decision)}
                </p>
                <p className="mt-1 text-sm">{item.reason}</p>
                <p className="mt-1 text-xs text-muted">
                  {time(item.created_at)}
                </p>
              </div>
            ))}
            {interviews.data?.map((item) => (
              <div key={item.id} className="data-row">
                <p className="text-sm font-semibold">
                  Interview: {label(item.status)}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {time(item.scheduled_at)} | {label(item.format)} |{" "}
                  {item.location_or_link}
                </p>
                {item.outcome && (
                  <p className="mt-1 text-sm">Outcome: {label(item.outcome)}</p>
                )}
                <InterviewHistoryRows id={item.id} />
              </div>
            ))}
            {!screenings.isPending &&
              !decisions.isPending &&
              !screenings.data?.length &&
              !decisions.data?.length &&
              !interviews.data?.length && (
                <p className="border-b border-border py-5 text-sm text-muted">
                  No evidence recorded yet
                </p>
              )}
          </section>
          <section className="mt-8">
            <h3 className="mb-3 text-base font-semibold">Status history</h3>
            <Feedback pending={history.isPending} error={history.error} />
            {history.data?.map((item) => (
              <div
                key={item.id}
                className="data-row flex justify-between gap-4"
              >
                <span className="text-sm">
                  {label(item.to_status)}
                  {item.reason ? ` | ${item.reason}` : ""}
                </span>
                <span className="shrink-0 text-xs text-muted">
                  {time(item.occurred_at)}
                </span>
              </div>
            ))}
          </section>
        </>
      )}
    </>
  );
}

function InterviewHistoryRows({ id }: { id: string }) {
  const query = useQuery({
    queryKey: ["matching", "interview-history", id],
    queryFn: () => all<InterviewHistory>(`/interviews/${id}/history`),
  });
  if (query.isPending)
    return <p className="mt-2 text-xs text-muted">Loading history...</p>;
  if (query.error)
    return <p className="mt-2 text-xs text-red-700">{query.error.message}</p>;
  return (
    <ol className="mt-2 border-l border-border pl-3">
      {query.data?.map((item) => (
        <li key={item.id} className="py-1 text-xs text-muted">
          {label(item.to_status)} | {time(item.occurred_at)}
          {item.reason ? ` | ${item.reason}` : ""}
        </li>
      ))}
    </ol>
  );
}

function InterviewDay({
  user,
  onCandidate,
  onEditor,
}: {
  user: Me;
  onCandidate: (id: string) => void;
  onEditor: (value: Editor) => void;
}) {
  const [day, setDay] = useState(new Date().toISOString().slice(0, 10));
  const query = useQuery({
    queryKey: ["matching", "interviews", day],
    queryFn: () => all<Interview>(`/interviews?day=${day}`),
  });
  const act = (
    row: Interview,
    action: string,
    fields: Field[],
    extra: Record<string, unknown> = {},
  ) =>
    onEditor({
      title: label(action),
      path: `/interviews/${row.id}/${action}`,
      fields,
      extra: { version: row.version, ...extra },
    });
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">Interview Day</h2>
        <div className="flex gap-2">
          <input
            className="field"
            aria-label="Interview date"
            type="date"
            value={day}
            onChange={(event) => setDay(event.target.value)}
          />
          <Refresh action={() => void query.refetch()} />
        </div>
      </div>
      <Feedback pending={query.isPending} error={query.error} />
      <div className="border-t border-border">
        {query.data?.map((row) => (
          <article key={row.id} className="data-row">
            <button
              className="w-full text-left"
              onClick={() => onCandidate(row.candidate_vacancy_id)}
            >
              <span className="text-sm font-semibold">
                {time(row.scheduled_at)} | {row.participant_name}
              </span>
              <span className="mt-1 block text-xs text-muted">
                {row.vacancy_title} | {label(row.format)} |{" "}
                {row.location_or_link} | {label(row.status)}
              </span>
            </button>
            {user.permissions.includes("interview:edit") && (
              <div className="mt-3 flex flex-wrap gap-2">
                {["SCHEDULED", "RESCHEDULED"].includes(row.status) && (
                  <>
                    <button
                      className="command"
                      onClick={() =>
                        act(row, "attend", [
                          {
                            key: "reason",
                            label: "Attendance note",
                            type: "textarea",
                            required: true,
                          },
                        ])
                      }
                    >
                      <Check className="h-4 w-4" />
                      Attended
                    </button>
                    <button
                      className="command"
                      onClick={() =>
                        act(row, "no-show", [
                          {
                            key: "reason",
                            label: "Reason",
                            type: "textarea",
                            required: true,
                          },
                        ])
                      }
                    >
                      No-show
                    </button>
                    <button
                      className="command"
                      onClick={() =>
                        act(row, "reschedule", [
                          {
                            key: "scheduled_at",
                            label: "New date and time (Ghana time)",
                            type: "datetime-local",
                            required: true,
                          },
                          {
                            key: "reason",
                            label: "Reason",
                            type: "textarea",
                            required: true,
                          },
                        ])
                      }
                    >
                      Reschedule
                    </button>
                    <button
                      className="command"
                      onClick={() =>
                        act(row, "cancel", [
                          {
                            key: "reason",
                            label: "Reason",
                            type: "textarea",
                            required: true,
                          },
                        ])
                      }
                    >
                      Cancel
                    </button>
                  </>
                )}
                {row.status === "ATTENDED" && (
                  <button
                    className="command primary"
                    onClick={() =>
                      act(row, "outcome", [
                        {
                          key: "outcome",
                          label: "Outcome",
                          type: "select",
                          required: true,
                          options: [
                            "PASSED",
                            "REJECTED",
                            "PENDING_EMPLOYER_DECISION",
                            "NOT_APPLICABLE",
                          ].map((value) => ({ value, label: label(value) })),
                        },
                        {
                          key: "reason",
                          label: "Outcome note",
                          type: "textarea",
                          required: true,
                        },
                      ])
                    }
                  >
                    Record outcome
                  </button>
                )}
              </div>
            )}
          </article>
        ))}
      </div>
      {query.data?.length === 0 && (
        <div className="flex min-h-44 flex-col items-center justify-center gap-3 border-b border-border text-muted">
          <CalendarDays className="h-6 w-6" />
          <p className="text-sm">No interviews scheduled</p>
        </div>
      )}
    </>
  );
}
