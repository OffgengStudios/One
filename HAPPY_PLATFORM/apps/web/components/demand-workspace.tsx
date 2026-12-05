"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Archive,
  MessageSquarePlus,
  Phone,
  Building2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Upload,
} from "lucide-react";
import { useEffect, useState } from "react";
import { announceRecord } from "@/lib/route";
import { all, api, ApiError, downloadGet, Me, time } from "@/lib/api";
import { rememberRecent } from "@/lib/recent";
import { NextStep, RecordFacts } from "./ui/record-header";
import { SortHeader, SortSelect } from "./ui/sort-header";
import {
  contactFields,
  DemandPage,
  DemandRecord,
  display,
  employerFields,
  Field,
  Owner,
  partnershipFields,
  reasonField,
  requirementFields,
  vacancyFields,
} from "@/lib/demand";
import { DemandForm, Editor } from "./demand-form";
import { SavedViews, ViewFilters } from "./saved-views";
import { StatusBadge, Tone, toneText } from "./ui/status-badge";
import {
  InteractionTimeline,
  LogInteraction,
  sinceLabel,
} from "./interaction-log";
import {
  describeRequirement,
  importanceLabel,
  RequirementBuilder,
  toDraft,
} from "./requirement-builder";

type Kind = "employers" | "vacancies";
function employerEditor(fields: Field[], user: Me): Editor {
  return {
    title: "New employer",
    path: "/organizations",
    fields: [
      ...fields,
      { key: "mou_required", label: "MOU required", type: "checkbox" },
    ],
    initial: {
      organization_type: "EMPLOYER",
      mou_required: true,
      relationship_owner_id: user.permissions.includes("workspace_demand:view")
        ? user.id
        : null,
    },
  };
}
function vacancyEditor(
  fields: Field[],
  employers: DemandRecord[],
  user: Me,
  organizationId?: string,
): Editor {
  return {
    title: "New vacancy",
    path: "/vacancies",
    fields: organizationId
      ? fields
      : [
          {
            key: "organization_id",
            label: "Employer",
            type: "select",
            required: true,
            options: employers.map((row) => ({
              value: row.id,
              label: String(row.name),
            })),
          },
          ...fields,
        ],
    initial: {
      required_headcount: 1,
      priority: "NORMAL",
      salary_currency: "GHS",
      demand_owner_id: user.permissions.includes("workspace_demand:view")
        ? user.id
        : null,
    },
    extra: organizationId ? { organization_id: organizationId } : {},
  };
}
const pathFor = (kind: Kind) =>
  kind === "employers" ? "/organizations" : "/vacancies";
const label = (value: unknown) => display(value);
type Metric = {
  code: string;
  label: string;
  value: number;
  resource: Kind;
  filters: Record<string, string>;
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
        Loading records...
      </p>
    );
  if (error)
    return (
      <p role="alert" className="py-4 text-sm text-danger">
        {error.message}
      </p>
    );
  return null;
}
function Refresh({ onClick }: { onClick: () => void }) {
  return (
    <button
      className="icon-button"
      title="Refresh"
      aria-label="Refresh"
      onClick={onClick}
    >
      <RefreshCw className="h-4 w-4" />
    </button>
  );
}
function Details({ fields, row }: { fields: Field[]; row: DemandRecord }) {
  return (
    <dl className="grid gap-x-8 gap-y-5 border-y border-border py-5 sm:grid-cols-2 xl:grid-cols-3">
      {fields
        .filter(
          (field) => !["duplicate_acknowledged", "reason"].includes(field.key),
        )
        .map((field) => {
          const value = row[field.key];
          const option = field.options?.find(
            (option) => option.value === String(value),
          );
          return (
            <div className="min-w-0" key={field.key}>
              <dt className="text-xs text-muted">{field.label}</dt>
              <dd className="mt-1 whitespace-pre-wrap break-words text-sm">
                {option?.label ?? display(value)}
              </dd>
            </div>
          );
        })}
    </dl>
  );
}

export function DemandWorkspace({
  view,
  user,
  initialSelection = null,
  initialCreate = false,
}: {
  view: string;
  user: Me;
  initialSelection?: { kind: Kind; id: string } | null;
  initialCreate?: boolean;
}) {
  const client = useQueryClient();
  const [screen, setScreen] = useState(view);
  const [selection, setSelection] = useState<{ kind: Kind; id: string } | null>(
    initialSelection,
  );
  useEffect(() => {
    announceRecord(selection?.kind ?? "employers", selection?.id ?? null);
  }, [selection]);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [trail, setTrail] = useState<{ kind: Kind; id: string }[]>([]);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [createPending, setCreatePending] = useState(initialCreate);
  const can = (permission: string) => user.permissions.includes(permission);
  const loadOwners = can("workspace_demand:view") || can("vacancy:edit");
  const owners = useQuery({
    queryKey: ["demand", "owners"],
    queryFn: () => api<{ items: Owner[] }>("/demand/owners"),
    enabled: loadOwners,
  });
  const references = useQuery({
    queryKey: ["demand", "references"],
    queryFn: () =>
      api<Record<string, { value: string; label: string }[]>>(
        "/demand/reference-data",
      ),
  });
  const employerOptions = useQuery({
    queryKey: ["demand", "employer-options"],
    queryFn: () => all<DemandRecord>("/organizations"),
    enabled: can("vacancy:create") && can("organization:view"),
  });
  function fieldsWithOwners(fields: Field[], vacancy = false): Field[] {
    return fields.map((field) => {
      if (
        ["owner_id", "relationship_owner_id", "demand_owner_id"].includes(
          field.key,
        )
      ) {
        return {
          ...field,
          options:
            owners.data?.items
              .filter((owner) =>
                vacancy && field.key === "owner_id"
                  ? owner.recruiter
                  : owner.demand,
              )
              .map((owner) => ({ value: owner.id, label: owner.full_name })) ??
            [],
        };
      }
      if (field.key === "priority")
        return { ...field, options: references.data?.priority ?? [] };
      if (field.key === "salary_frequency")
        return { ...field, options: references.data?.salary_frequency ?? [] };
      return field;
    });
  }
  const employer = fieldsWithOwners(employerFields);
  const vacancy = fieldsWithOwners(vacancyFields, true);
  const partnership = fieldsWithOwners(partnershipFields);
  const referencesUnavailable =
    (loadOwners && (owners.isPending || !!owners.error)) ||
    references.isPending ||
    !!references.error ||
    (can("vacancy:create") &&
      can("organization:view") &&
      (employerOptions.isPending || !!employerOptions.error));
  useEffect(() => {
    if (!createPending || referencesUnavailable) return;
    setCreatePending(false);
    if (
      view === "employers" &&
      user.permissions.includes("organization:create") &&
      user.permissions.includes("organization:view")
    )
      setEditor(employerEditor(employer, user));
    if (
      view === "vacancies" &&
      user.permissions.includes("vacancy:create") &&
      user.permissions.includes("vacancy:view")
    )
      setEditor(vacancyEditor(vacancy, employerOptions.data ?? [], user));
  }, [
    createPending,
    referencesUnavailable,
    view,
    user,
    employer,
    vacancy,
    employerOptions.data,
  ]);
  async function saved(row: Record<string, unknown>) {
    await client.invalidateQueries({ queryKey: ["demand"] });
    setEditor(null);
    if (editor?.title === "New employer")
      setSelection({ kind: "employers", id: String(row.id) });
    if (editor?.title === "New vacancy")
      setSelection({ kind: "vacancies", id: String(row.id) });
  }
  function open(kind: Kind, id: string) {
    if (selection) setTrail([...trail, selection]);
    setSelection({ kind, id });
  }
  function createVacancy(organizationId?: string) {
    setEditor(
      vacancyEditor(vacancy, employerOptions.data ?? [], user, organizationId),
    );
  }
  return (
    <div className="min-w-0">
      {createPending && referencesUnavailable && (
        <div className="mb-5 flex items-center justify-between gap-3 border-b border-border pb-4">
          {!(owners.error || references.error || employerOptions.error) && (
            <p role="status" className="text-sm text-muted">
              Loading form...
            </p>
          )}
          <button
            type="button"
            className="command"
            onClick={() => setCreatePending(false)}
          >
            Cancel
          </button>
        </div>
      )}
      {(owners.error || references.error || employerOptions.error) && (
        <div className="mb-5 flex items-center justify-between gap-3 border-b border-border pb-4">
          <p role="alert" className="text-sm text-danger">
            Staff or reference data is unavailable.
          </p>
          <button
            className="icon-button"
            title="Retry reference data"
            aria-label="Retry reference data"
            onClick={() =>
              void client.invalidateQueries({ queryKey: ["demand"] })
            }
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      )}
      {selection ? (
        <RecordDetail
          key={selection.kind + selection.id}
          selection={selection}
          user={user}
          employerFields={employer}
          vacancyFields={vacancy}
          partnershipFields={partnership}
          blocked={referencesUnavailable}
          closureReasons={references.data?.closure_reason ?? []}
          onBack={() => {
            setSelection(trail[trail.length - 1] ?? null);
            setTrail(trail.slice(0, -1));
          }}
          onOpen={open}
          onEditor={setEditor}
          onVacancy={createVacancy}
        />
      ) : screen === "dashboard" ? (
        <Dashboard
          onOpen={(metric) => {
            setScreen(metric.resource);
            setFilters(metric.filters);
          }}
          onEmployer={(id) => open("employers", id)}
        />
      ) : screen === "work" ? (
        <MyWork user={user} onOpen={(id) => open("employers", id)} />
      ) : (
        <RecordList
          key={screen + JSON.stringify(filters)}
          kind={screen as Kind}
          user={user}
          initialFilters={filters}
          onOpen={open}
          onVacancyCreate={() => createVacancy()}
          onCreate={() => setEditor(employerEditor(employer, user))}
          blocked={referencesUnavailable}
          owners={owners.data?.items ?? []}
        />
      )}
      {editor && (
        <DemandForm
          editor={editor}
          onClose={() => setEditor(null)}
          onSaved={saved}
          onReview={async () => {
            await client.invalidateQueries({ queryKey: ["demand"] });
            setEditor(null);
          }}
        />
      )}
    </div>
  );
}

function Dashboard({
  onOpen,
  onEmployer,
}: {
  onOpen: (metric: Metric) => void;
  onEmployer: (id: string) => void;
}) {
  const query = useQuery({
    queryKey: ["demand", "dashboard"],
    queryFn: () => api<{ metrics: Metric[] }>("/demand/dashboard"),
  });
  return (
    <>
      <div className="mb-6 flex items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">Demand Dashboard</h2>
        <Refresh onClick={() => void query.refetch()} />
      </div>
      <Feedback pending={query.isPending} error={query.error} />
      {query.data && (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {query.data.metrics.map((metric) => (
            <button
              key={metric.code}
              onClick={() => onOpen(metric)}
              title={metric.code}
              className="metric-card"
            >
              <span className="block text-sm text-muted">{metric.label}</span>
              <strong className="mt-3 block text-2xl font-semibold">
                {metric.value.toLocaleString()}
              </strong>
              <ArrowRight
                className="mt-2 h-4 w-4 text-muted"
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
      )}
      <section className="mt-9">
        <h3 className="text-base font-semibold">Needs attention</h3>
        <Attention onOpen={onEmployer} />
      </section>
    </>
  );
}
function Attention({ onOpen }: { onOpen: (id: string) => void }) {
  const query = useQuery({
    queryKey: ["demand", "attention"],
    queryFn: () => all<DemandRecord>("/organizations?status=MOU_PENDING"),
  });
  return (
    <>
      <Feedback pending={query.isPending} error={query.error} />
      {query.data?.map((row) => (
        <button
          key={row.id}
          className="data-row flex w-full items-center justify-between gap-3 text-left"
          onClick={() => onOpen(row.id)}
        >
          <span className="min-w-0 break-words text-sm font-medium">
            {row.name}
          </span>
          <span className="shrink-0 text-xs text-muted">MOU pending</span>
        </button>
      ))}
      {query.data?.length === 0 && (
        <p className="mt-4 border-y border-border py-8 text-sm text-muted">
          No pending MOUs
        </p>
      )}
    </>
  );
}
function MyWork({ user, onOpen }: { user: Me; onOpen: (id: string) => void }) {
  const client = useQueryClient();
  const [logging, setLogging] = useState<DemandRecord | null>(null);
  const canLog = user.permissions.includes("partnership:edit");
  const query = useQuery({
    queryKey: ["demand", "work"],
    queryFn: () => all<DemandRecord>("/demand/my-work"),
  });
  return (
    <>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">My Work</h2>
          <p className="mt-1 text-sm text-muted">
            Employer follow-ups you own, soonest due first.
          </p>
        </div>
        <Refresh onClick={() => void query.refetch()} />
      </div>
      <Feedback pending={query.isPending} error={query.error} />
      {[
        "Overdue",
        "Due today",
        "Upcoming",
        "High priority",
        "Recently assigned",
      ].map((bucket) => {
        const rows = query.data?.filter((row) =>
          bucket === "High priority"
            ? ["HIGH", "URGENT"].includes(String(row.priority))
            : bucket === "Recently assigned"
              ? row.recently_assigned
              : row.bucket === bucket,
        );
        return (
          <section key={bucket} aria-label={bucket} className="mb-7">
            <h3
              className={`border-b border-border pb-3 text-sm font-semibold ${
                bucket === "Overdue" && rows?.length ? toneText.danger : ""
              }`}
            >
              {bucket}{" "}
              <span className="ml-2 text-muted">{rows?.length ?? 0}</span>
            </h3>
            {rows?.map((row) => {
              const contact = row.contact as {
                full_name: string;
                phone: string | null;
              } | null;
              return (
                <div
                  key={row.id}
                  className="data-row flex flex-wrap items-center justify-between gap-3"
                >
                  <button
                    className="min-w-[14rem] flex-1 text-left hover:text-primary"
                    onClick={() => onOpen(String(row.organization_id))}
                  >
                    <span className="block break-words text-sm font-medium">
                      {display(row.title)}
                    </span>
                    <span className="mt-1 block text-xs text-muted">
                      {String(row.organization_name)} | {label(row.priority)} |{" "}
                      {sinceLabel(row.last_contact_at)}
                    </span>
                  </button>
                  <span className="flex flex-wrap items-center gap-3 text-xs text-muted">
                    {contact?.phone && (
                      <a
                        className="flex items-center gap-1 text-primary hover:underline"
                        href={"tel:" + contact.phone}
                        title={"Call " + contact.full_name}
                      >
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                        {contact.full_name}
                      </a>
                    )}
                    <span>
                      {row.due_at ? time(String(row.due_at)) : "No due date"}
                    </span>
                    {canLog && (
                      <button
                        className="icon-button"
                        title="Log activity"
                        aria-label={
                          "Log activity for " + String(row.organization_name)
                        }
                        onClick={() => setLogging(row)}
                      >
                        <MessageSquarePlus className="h-4 w-4" />
                      </button>
                    )}
                  </span>
                </div>
              );
            })}
            {rows?.length === 0 && (
              <p className="py-6 text-sm text-muted">No assigned actions</p>
            )}
          </section>
        );
      })}
      {logging && (
        <LogInteraction
          organizationId={String(logging.organization_id)}
          organizationName={String(logging.organization_name)}
          canSeeContacts={user.permissions.includes(
            "organization_contact:view",
          )}
          onClose={() => setLogging(null)}
          onSaved={async () => {
            setLogging(null);
            await client.invalidateQueries({ queryKey: ["demand"] });
          }}
        />
      )}
    </>
  );
}

function RecordList({
  kind,
  user,
  initialFilters,
  onOpen,
  onCreate,
  onVacancyCreate,
  blocked,
  owners = [],
}: {
  kind: Kind;
  user: Me;
  initialFilters: Record<string, string>;
  onOpen: (kind: Kind, id: string) => void;
  onCreate: () => void;
  onVacancyCreate: () => void;
  blocked: boolean;
  owners?: Owner[];
}) {
  const ownerOf = (id: unknown) =>
    id
      ? (owners.find((owner) => owner.id === String(id))?.full_name ??
        "Assigned")
      : "Unassigned";
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(initialFilters.status ?? "");
  const [cursor, setCursor] = useState<string | null>(null);
  const [previous, setPrevious] = useState<(string | null)[]>([]);
  const [mine, setMine] = useState(false);
  const [archived, setArchived] = useState(false);
  const [pipeline, setPipeline] = useState(false);
  const [sector, setSector] = useState("");
  const [location, setLocation] = useState("");
  const [priority, setPriority] = useState("");
  const [sort, setSort] = useState("");
  const current: ViewFilters = {
    q: search,
    status,
    mine,
    archived,
    pipeline,
    sector,
    location,
    priority,
  };
  const applyView = (view: ViewFilters) => {
    setSearch(String(view.q ?? ""));
    setStatus(String(view.status ?? ""));
    setMine(Boolean(view.mine));
    setArchived(Boolean(view.archived));
    setPipeline(Boolean(view.pipeline));
    setSector(String(view.sector ?? ""));
    setLocation(String(view.location ?? ""));
    setPriority(String(view.priority ?? ""));
    setCursor(null);
    setPrevious([]);
  };
  const options =
    kind === "employers"
      ? [
          "ACTIVE",
          "MOU_PENDING",
          "INACTIVE",
          "LEAD",
          "CONTACTED",
          "ENGAGED",
          "INTERESTED",
          "MOU_SIGNED",
          "DECLINED",
        ]
      : [
          "DRAFT",
          "PENDING_CONFIRMATION",
          "ACTIVE",
          "PARTIALLY_FILLED",
          "ON_HOLD",
          "FULLY_FILLED",
          "CLOSED",
          "CANCELLED",
        ];
  const params = new URLSearchParams({
    ...initialFilters,
    q: search,
    ...(status ? { status } : {}),
    ...(cursor ? { cursor } : {}),
    ...(mine ? { owner_id: user.id } : {}),
    ...(archived ? { archived: "true" } : {}),
    ...(pipeline ? { pipeline_only: "true" } : {}),
    ...(sector ? { sector } : {}),
    ...(location ? { location } : {}),
    ...(priority ? { priority } : {}),
    ...(sort ? { sort } : {}),
  });
  if (!status) params.delete("status");
  function sortBy(value: string) {
    setCursor(null);
    setPrevious([]);
    setSort(value);
  }
  const sortColumns = kind === "employers" ? EMPLOYER_SORT : VACANCY_SORT;
  const path = pathFor(kind) + "?" + params;
  const query = useQuery({
    queryKey: ["demand", "list", path],
    queryFn: () => api<DemandPage>(path),
  });
  const title = kind === "employers" ? "Employers" : "Vacancies";
  function reset() {
    setCursor(null);
    setPrevious([]);
  }
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">{title}</h2>
        <div className="flex gap-2">
          <Refresh onClick={() => void query.refetch()} />
          {kind === "employers" &&
            user.permissions.includes("organization:create") && (
              <button
                className="command primary"
                disabled={blocked}
                onClick={onCreate}
              >
                <Plus className="h-4 w-4" />
                New employer
              </button>
            )}
          {kind === "vacancies" &&
            user.permissions.includes("vacancy:create") &&
            user.permissions.includes("organization:view") && (
              <button
                className="command primary"
                disabled={blocked}
                onClick={onVacancyCreate}
              >
                <Plus className="h-4 w-4" />
                New vacancy
              </button>
            )}
        </div>
      </div>
      <div className="mb-3">
        <SavedViews listKey={kind} current={current} onApply={applyView} />
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <label className="relative min-w-0 basis-full sm:max-w-sm sm:flex-1 sm:basis-auto">
          <span className="sr-only">Search {title.toLowerCase()}</span>
          <Search
            className="absolute left-3 top-3 h-4 w-4 text-muted"
            aria-hidden="true"
          />
          <input
            className="field pl-9"
            maxLength={200}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              reset();
            }}
          />
        </label>
        <label className="min-w-0">
          <span className="sr-only">Status filter</span>
          <select
            className="field max-w-56 capitalize"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPipeline(false);
              reset();
            }}
          >
            <option value="">All statuses</option>
            {options.map((value) => (
              <option key={value} value={value}>
                {label(value)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={mine}
            onChange={(event) => {
              setMine(event.target.checked);
              reset();
            }}
          />
          Assigned to me
        </label>
        {kind === "employers" && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={archived}
              onChange={(event) => {
                setArchived(event.target.checked);
                reset();
              }}
            />
            Archived
          </label>
        )}
        {kind === "employers" && (
          <input
            className="field min-w-0 flex-1 sm:max-w-40"
            aria-label="Sector"
            placeholder="Sector"
            maxLength={60}
            value={sector}
            onChange={(event) => {
              setSector(event.target.value);
              reset();
            }}
          />
        )}
        <input
          className="field min-w-0 flex-1 sm:max-w-40"
          aria-label="Location"
          placeholder="Location"
          maxLength={150}
          value={location}
          onChange={(event) => {
            setLocation(event.target.value);
            reset();
          }}
        />
        {kind === "vacancies" && (
          <select
            className="field min-w-0 flex-1 sm:max-w-40"
            aria-label="Priority"
            value={priority}
            onChange={(event) => {
              setPriority(event.target.value);
              reset();
            }}
          >
            <option value="">Any priority</option>
            {["NORMAL", "HIGH", "URGENT"].map((value) => (
              <option key={value} value={value}>
                {label(value)}
              </option>
            ))}
          </select>
        )}
      </div>
      <Feedback pending={query.isPending} error={query.error} />
      {kind === "employers" && (
        <div
          role="tablist"
          aria-label="Employer views"
          className="mb-5 flex flex-wrap gap-1 border-b border-border"
        >
          {["Pipeline", "Active", "MOU pending", "Inactive", "All"].map(
            (item) => {
              const current = pipeline
                ? "Pipeline"
                : status === "ACTIVE"
                  ? "Active"
                  : status === "MOU_PENDING"
                    ? "MOU pending"
                    : status === "INACTIVE"
                      ? "Inactive"
                      : !status
                        ? "All"
                        : null;
              return (
                <button
                  key={item}
                  role="tab"
                  aria-selected={current === item}
                  className={
                    "border-b-2 px-3 py-3 text-sm " +
                    (current === item
                      ? "border-primary font-medium text-primary"
                      : "border-transparent text-muted")
                  }
                  onClick={() => {
                    setPipeline(item === "Pipeline");
                    setStatus(
                      item === "Active"
                        ? "ACTIVE"
                        : item === "MOU pending"
                          ? "MOU_PENDING"
                          : item === "Inactive"
                            ? "INACTIVE"
                            : "",
                    );
                    reset();
                  }}
                >
                  {item}
                </button>
              );
            },
          )}
        </div>
      )}
      {query.data && query.data.items.length > 0 && (
        <p className="mb-2 text-xs text-muted" role="status">
          {query.data.items.length}
          {query.data.next_cursor ? "+" : ""} {title.toLowerCase()}
          {previous.length ? ` (page ${previous.length + 1})` : ""}
        </p>
      )}
      <div className="border-t border-border">
        {query.data && query.data.items.length > 0 && (
          <>
            <div className="py-2 lg:hidden">
              <SortSelect columns={sortColumns} sort={sort} onSort={sortBy} />
            </div>
            <SortHeader
              columns={sortColumns}
              sort={sort}
              onSort={sortBy}
              className={
                (kind === "employers" ? EMPLOYER_COLUMNS : VACANCY_COLUMNS) +
                " pt-2"
              }
            />
          </>
        )}
        {query.data?.items.map((row) => (
          <button
            key={row.id}
            className={
              "data-row w-full items-center text-left hover:bg-white " +
              (kind === "employers" ? EMPLOYER_COLUMNS : VACANCY_COLUMNS)
            }
            onClick={() => onOpen(kind, row.id)}
          >
            <span className="min-w-0">
              <span className="block break-words text-sm font-semibold">
                {row.name ?? row.title}
              </span>
              <span className="mt-1 block break-words text-xs text-muted">
                {kind === "employers"
                  ? display(row.organization_code)
                  : display(row.vacancy_code) + " | " + row.organization_name}
              </span>
            </span>
            <span>
              <StatusBadge
                tone={row.archived_at ? "neutral" : statusTone(row.status)}
              >
                {row.archived_at ? "Archived" : label(row.status)}
              </StatusBadge>
            </span>
            {kind === "employers" ? (
              <>
                <span className="text-xs lg:text-sm">
                  <span className="text-muted lg:hidden">Owner: </span>
                  {ownerOf(row.relationship_owner_id)}
                </span>
                <span className="text-xs lg:text-sm">
                  <span className="text-muted lg:hidden">Sector: </span>
                  {display(row.sector_code)}
                </span>
                <span className="text-xs lg:text-sm">
                  <span className="text-muted lg:hidden">Open vacancies: </span>
                  {row.open_vacancies === undefined
                    ? "—"
                    : String(row.open_vacancies)}
                </span>
                <span className="text-xs lg:text-sm">
                  <span className="text-muted lg:hidden">Last contact: </span>
                  {row.last_contact_at === undefined
                    ? "—"
                    : row.last_contact_at
                      ? display(String(row.last_contact_at).slice(0, 10))
                      : "Never"}
                </span>
              </>
            ) : (
              <>
                <span className="text-xs lg:text-sm">
                  <span className="text-muted lg:hidden">Priority: </span>
                  {label(row.priority)}
                </span>
                <span className="text-xs lg:text-sm">
                  <span className="text-muted lg:hidden">Positions: </span>
                  {row.headcount
                    ? `${row.headcount.outstanding} of ${row.headcount.required} open`
                    : "—"}
                </span>
                <span className="text-xs lg:text-sm">
                  <span className="text-muted lg:hidden">Deadline: </span>
                  {display(row.deadline)}
                </span>
                <span className="text-xs lg:text-sm">
                  <span className="text-muted lg:hidden">Demand owner: </span>
                  {ownerOf(row.demand_owner_id)}
                </span>
              </>
            )}
            <span className="text-xs text-muted">
              {display(String(row.updated_at ?? "").slice(0, 10) || null)}
            </span>
          </button>
        ))}
        {query.data?.items.length === 0 && (
          <div className="flex min-h-44 flex-col items-center justify-center gap-3 border-b border-border text-muted">
            {kind === "employers" ? (
              <Building2 className="h-6 w-6" />
            ) : (
              <ClipboardList className="h-6 w-6" />
            )}
            <p className="text-sm">No {title.toLowerCase()} found</p>
          </div>
        )}
      </div>
      <div className="mt-5 flex items-center justify-between gap-3 text-sm text-muted">
        <span>Page {previous.length + 1}</span>
        <div className="flex gap-2">
          <button
            className="icon-button"
            title="Previous page"
            aria-label="Previous page"
            disabled={!previous.length || query.isPending}
            onClick={() => {
              setCursor(previous[previous.length - 1]);
              setPrevious(previous.slice(0, -1));
            }}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            className="icon-button"
            title="Next page"
            aria-label="Next page"
            disabled={!query.data?.next_cursor || query.isPending}
            onClick={() => {
              setPrevious([...previous, cursor]);
              setCursor(query.data!.next_cursor);
            }}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </>
  );
}

function RecordDetail({
  selection,
  user,
  employerFields,
  vacancyFields,
  partnershipFields,
  blocked,
  closureReasons,
  onBack,
  onOpen,
  onEditor,
  onVacancy,
}: {
  selection: { kind: Kind; id: string };
  user: Me;
  employerFields: Field[];
  vacancyFields: Field[];
  partnershipFields: Field[];
  blocked: boolean;
  closureReasons: { value: string; label: string }[];
  onBack: () => void;
  onOpen: (kind: Kind, id: string) => void;
  onEditor: (editor: Editor) => void;
  onVacancy: (id: string) => void;
}) {
  const { kind, id } = selection;
  const [tab, setTab] = useState("Overview");
  const [logging, setLogging] = useState(false);
  const client = useQueryClient();
  const path = pathFor(kind) + "/" + id;
  const query = useQuery({
    queryKey: ["demand", "detail", path],
    queryFn: () => api<DemandRecord>(path),
  });
  const row = query.data;
  useEffect(() => {
    if (row)
      rememberRecent(user.id, {
        entity_type: kind === "employers" ? "ORGANIZATION" : "VACANCY",
        id: row.id,
        code: display(row.organization_code ?? row.vacancy_code),
        label: String(row.name ?? row.title ?? ""),
        context: kind === "vacancies" ? (row.organization_name ?? null) : null,
      });
  }, [row, kind, user.id]);
  const can = (permission: string) => user.permissions.includes(permission);
  const editable =
    can(kind === "employers" ? "organization:edit" : "vacancy:edit") &&
    !row?.archived_at;
  const tabs =
    kind === "employers"
      ? [
          "Overview",
          ...(can("partnership:view") ? ["Interactions"] : []),
          ...(can("organization_contact:view") ? ["Contacts"] : []),
          ...(can("partnership:view") ? ["Partnership / MOU"] : []),
          ...(can("vacancy:view") ? ["Vacancies"] : []),
          "Activity",
        ]
      : [
          "Overview",
          ...(can("organization:view") ? ["Employer"] : []),
          ...(can("job_description:view") ? ["Job descriptions"] : []),
          "Requirements",
          "Changes",
          "Activity",
        ];
  const fields = kind === "employers" ? employerFields : vacancyFields;
  return (
    <>
      <button
        className="mb-5 flex items-center gap-2 text-sm text-muted hover:text-primary"
        onClick={onBack}
      >
        <ArrowLeft className="h-4 w-4" />
        Back
      </button>
      <Feedback pending={query.isPending} error={query.error} />
      {row && (
        <>
          <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="mb-2 text-xs text-muted">
                {display(row.organization_code ?? row.vacancy_code)}
              </p>
              <h2 className="break-words text-xl font-semibold">
                {row.name ?? row.title}
              </h2>
              <p className="mt-2 text-sm capitalize text-muted">
                {label(row.status)}
                {row.archived_at ? " | Archived" : ""}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Refresh onClick={() => void query.refetch()} />
              {kind === "employers" &&
                !row.archived_at &&
                can("partnership:edit") && (
                  <button className="command" onClick={() => setLogging(true)}>
                    <MessageSquarePlus className="h-4 w-4" />
                    Log activity
                  </button>
                )}
              {editable && (
                <button
                  className="command"
                  disabled={blocked}
                  onClick={() =>
                    onEditor({
                      title:
                        kind === "employers" ? "Edit employer" : "Edit vacancy",
                      path,
                      method: "PATCH",
                      fields:
                        kind === "employers"
                          ? fields
                          : [...fields, reasonField],
                      initial: row,
                      extra: { version: row.version },
                    })
                  }
                >
                  <Pencil className="h-4 w-4" />
                  Edit
                </button>
              )}
              {kind === "employers" &&
                !row.archived_at &&
                can("vacancy:create") && (
                  <button
                    className="command primary"
                    disabled={blocked}
                    onClick={() => onVacancy(id)}
                  >
                    <Plus className="h-4 w-4" />
                    New vacancy
                  </button>
                )}
              {kind === "employers" && editable && (
                <button
                  className="icon-button"
                  title="Archive employer"
                  aria-label="Archive employer"
                  onClick={() =>
                    onEditor({
                      title: "Archive employer",
                      path: path + "/archive",
                      fields: [reasonField],
                      extra: { version: row.version },
                    })
                  }
                >
                  <Archive className="h-4 w-4" />
                </button>
              )}
              {kind === "vacancies" &&
                editable &&
                row.allowed_transitions?.length !== 0 && (
                  <button
                    className="command"
                    onClick={() =>
                      onEditor({
                        title: "Change vacancy status",
                        path: path + "/transition",
                        fields: [
                          {
                            key: "to_status",
                            label: "Next status",
                            type: "select",
                            required: true,
                            options: row.allowed_transitions?.map((value) => ({
                              value,
                              label: label(value),
                            })),
                          },
                          {
                            key: "closure_reason",
                            label: "Closure reason",
                            type: "select",
                            options: closureReasons,
                          },
                          reasonField,
                          {
                            key: "closure_note",
                            label: "Closure note",
                            type: "textarea",
                            max: 5000,
                          },
                        ],
                        extra: { version: row.version },
                      })
                    }
                  >
                    <ArrowRight className="h-4 w-4" />
                    Change status
                  </button>
                )}
            </div>
          </div>
          <RecordFacts
            facts={
              kind === "employers"
                ? [
                    { label: "Partnership", value: label(row.status) },
                    {
                      label: "Relationship owner",
                      value: ownerName(fields, row, "relationship_owner_id"),
                    },
                    { label: "Sector", value: display(row.sector_code) },
                    {
                      label: "Last updated",
                      value: time((row.updated_at as string | null) ?? null),
                    },
                  ]
                : [
                    { label: "Status", value: label(row.status) },
                    {
                      label: "Action owner",
                      value: ownerName(fields, row, "owner_id"),
                    },
                    {
                      label: "Demand owner",
                      value: ownerName(fields, row, "demand_owner_id"),
                    },
                    { label: "Deadline", value: display(row.deadline) },
                    {
                      label: "Positions required",
                      value: row.headcount?.required ?? 0,
                    },
                    { label: "Started", value: row.headcount?.started ?? 0 },
                    {
                      label: "Confirmed placements",
                      value: row.headcount?.confirmed_placements ?? 0,
                    },
                    {
                      label: "Outstanding",
                      value: row.headcount?.outstanding ?? 0,
                    },
                  ]
            }
          />
          {kind === "vacancies" && !row.archived_at && (
            <VacancyNextStep row={row} />
          )}
          <div
            role="tablist"
            aria-label="Record sections"
            className="mb-6 flex flex-wrap gap-1 border-b border-border"
          >
            {tabs.map((item) => (
              <button
                role="tab"
                aria-selected={tab === item}
                key={item}
                onClick={() => setTab(item)}
                className={
                  "border-b-2 px-3 py-3 text-sm " +
                  (tab === item
                    ? "border-primary font-medium text-primary"
                    : "border-transparent text-muted")
                }
              >
                {item}
              </button>
            ))}
          </div>
          <div role="tabpanel" aria-label={tab}>
            {tab === "Overview" && <Details fields={fields} row={row} />}
            {tab === "Employer" && (
              <button
                className="command"
                onClick={() => onOpen("employers", String(row.organization_id))}
              >
                <Building2 className="h-4 w-4" />
                {row.organization_name}
              </button>
            )}
            {tab === "Contacts" && (
              <Contacts
                path={path + "/contacts"}
                canEdit={can("organization_contact:edit") && !row.archived_at}
                onEditor={onEditor}
              />
            )}
            {tab === "Partnership / MOU" && (
              <PartnershipSection
                path={path + "/partnership"}
                fields={partnershipFields}
                canEdit={can("partnership:edit") && !row.archived_at}
                canViewDocuments={can("partnership_document:view")}
                canEditDocuments={can("partnership_document:edit")}
                canDownloadDocuments={can("partnership_document:download")}
                blocked={blocked}
                onEditor={onEditor}
              />
            )}
            {tab === "Vacancies" && (
              <RelatedVacancies employerId={id} onOpen={onOpen} />
            )}
            {tab === "Requirements" && (
              <Requirements
                path={path + "/requirements"}
                vacancy={row}
                canEdit={editable}
                onEditor={onEditor}
              />
            )}
            {tab === "Job descriptions" && (
              <PrivateDocuments
                path={path + "/job-descriptions"}
                downloadBase="/job-descriptions"
                ownerVersion={row.version}
                canEdit={can("job_description:edit") && !row.archived_at}
                canDownload={can("job_description:download")}
              />
            )}
            {tab === "Interactions" && kind === "employers" && (
              <InteractionTimeline organizationId={id} />
            )}
            {(tab === "Changes" || tab === "Activity") && (
              <History
                path={path + (tab === "Changes" ? "/changes" : "/activity")}
                changes={tab === "Changes"}
              />
            )}
          </div>
        </>
      )}
      {logging && row && (
        <LogInteraction
          organizationId={id}
          organizationName={String(row.name)}
          canSeeContacts={can("organization_contact:view")}
          onClose={() => setLogging(false)}
          onSaved={async () => {
            setLogging(false);
            setTab("Interactions");
            await client.invalidateQueries({ queryKey: ["demand"] });
          }}
        />
      )}
    </>
  );
}
function Contacts({
  path,
  canEdit,
  onEditor,
}: {
  path: string;
  canEdit: boolean;
  onEditor: (editor: Editor) => void;
}) {
  const query = useQuery({
    queryKey: ["demand", "contacts", path],
    queryFn: () => all<DemandRecord>(path),
  });
  return (
    <>
      <div className="mb-4 flex justify-end gap-2">
        <Refresh onClick={() => void query.refetch()} />
        {canEdit && (
          <button
            className="command"
            onClick={() =>
              onEditor({
                title: "New contact",
                path,
                fields: contactFields,
                initial: { is_active: true },
              })
            }
          >
            <Plus className="h-4 w-4" />
            New contact
          </button>
        )}
      </div>
      <Feedback pending={query.isPending} error={query.error} />
      {query.data?.map((row) => (
        <div
          className="data-row flex items-start justify-between gap-4"
          key={row.id}
        >
          <div className="min-w-0">
            <p className="break-words text-sm font-medium">
              {display(row.full_name)} {row.is_primary ? "(primary)" : ""}
            </p>
            <p className="mt-1 break-words text-xs text-muted">
              {display(row.job_title)} | {row.is_active ? "Active" : "Inactive"}
            </p>
            <p className="mt-2 break-words text-sm">
              {display(row.phone_normalized)} | {display(row.email)}
            </p>
            {row.notes ? (
              <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted">
                {display(row.notes)}
              </p>
            ) : null}
          </div>
          {canEdit && (
            <button
              className="icon-button"
              title="Edit contact"
              aria-label={"Edit " + display(row.full_name)}
              onClick={() =>
                onEditor({
                  title: "Edit contact",
                  path: "/organization-contacts/" + row.id,
                  method: "PATCH",
                  fields: contactFields,
                  initial: row,
                  extra: { version: row.version },
                })
              }
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}
        </div>
      ))}
      {query.data?.length === 0 && (
        <p className="border-y border-border py-8 text-sm text-muted">
          No contacts recorded
        </p>
      )}
    </>
  );
}
function PartnershipSection({
  path,
  fields,
  canEdit,
  canViewDocuments,
  canEditDocuments,
  canDownloadDocuments,
  blocked,
  onEditor,
}: {
  path: string;
  fields: Field[];
  canEdit: boolean;
  canViewDocuments: boolean;
  canEditDocuments: boolean;
  canDownloadDocuments: boolean;
  blocked: boolean;
  onEditor: (editor: Editor) => void;
}) {
  const query = useQuery({
    queryKey: ["demand", "partnership", path],
    queryFn: () => api<DemandRecord>(path),
  });
  const history = useQuery({
    queryKey: ["demand", "partnership-history", path],
    queryFn: () => all<DemandRecord>(path + "s"),
  });
  const row = query.data;
  return (
    <>
      <Feedback pending={query.isPending} error={query.error} />
      {row && (
        <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold capitalize">
              {label(row.status)}
            </h3>
            <div className="flex gap-2">
              <Refresh onClick={() => void query.refetch()} />
              {canEdit && (
                <>
                  <button
                    className="command"
                    disabled={blocked}
                    onClick={() =>
                      onEditor({
                        title: "New partnership period",
                        path,
                        fields: fields.filter(
                          (field) => field.key !== "reason",
                        ),
                        initial: {
                          partnership_type: "RECRUITMENT",
                          start_date: new Date().toISOString().slice(0, 10),
                          mou_required: true,
                          priority: "NORMAL",
                        },
                      })
                    }
                  >
                    <Plus className="h-4 w-4" />
                    New period
                  </button>
                  <button
                    className="command"
                    disabled={blocked}
                    onClick={() =>
                      onEditor({
                        title: "Edit partnership",
                        path: "/partnerships/" + row.id,
                        method: "PATCH",
                        fields,
                        initial: row,
                        extra: { version: row.version },
                      })
                    }
                  >
                    <Pencil className="h-4 w-4" />
                    Edit partnership
                  </button>
                  {!!row.allowed_transitions?.length && (
                    <button
                      className="command primary"
                      onClick={() =>
                        onEditor({
                          title: "Change relationship status",
                          path: "/partnerships/" + row.id + "/transition",
                          fields: [
                            {
                              key: "to_status",
                              label: "Next status",
                              type: "select",
                              required: true,
                              options: row.allowed_transitions?.map(
                                (value) => ({ value, label: label(value) }),
                              ),
                            },
                            {
                              ...reasonField,
                              required: row.status === "INACTIVE",
                            },
                          ],
                          extra: { version: row.version },
                        })
                      }
                    >
                      <ArrowRight className="h-4 w-4" />
                      Change status
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
          <Details
            fields={fields.map((field) =>
              field.type === "datetime-local"
                ? { ...field, type: "text" }
                : field,
            )}
            row={{
              ...row,
              mou_sent_at: row.mou_sent_at
                ? time(String(row.mou_sent_at))
                : null,
              mou_signed_at: row.mou_signed_at
                ? time(String(row.mou_signed_at))
                : null,
              next_action_due_at: row.next_action_due_at
                ? time(String(row.next_action_due_at))
                : null,
            }}
          />
          {canViewDocuments && (
            <div className="mt-6 border-t border-border pt-5">
              <h4 className="mb-3 text-sm font-semibold">Agreement versions</h4>
              <PrivateDocuments
                path={`/partnerships/${row.id}/documents`}
                downloadBase="/partnership-documents"
                ownerVersion={row.version}
                canEdit={canEdit && canEditDocuments}
                canDownload={canDownloadDocuments}
              />
            </div>
          )}
          <div className="mt-6 border-t border-border pt-5">
            <h4 className="mb-3 text-sm font-semibold">Partnership history</h4>
            <Feedback pending={history.isPending} error={history.error} />
            {history.data?.map((period) => (
              <div className="data-row" key={period.id}>
                <p className="text-sm font-medium">
                  {label(period.partnership_type)} · {label(period.status)}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {display(period.start_date)} to{" "}
                  {display(period.end_date ?? "Present")}
                </p>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function PrivateDocuments({
  path,
  downloadBase,
  ownerVersion,
  canEdit,
  canDownload,
}: {
  path: string;
  downloadBase: string;
  ownerVersion: number;
  canEdit: boolean;
  canDownload: boolean;
}) {
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const query = useQuery({
    queryKey: ["demand", "private-documents", path],
    queryFn: () => all<DemandRecord>(path),
  });
  async function upload(file: File) {
    setBusy(true);
    setError("");
    const body = new FormData();
    body.set("version", String(ownerVersion));
    body.set("file", file);
    try {
      await api(path, "POST", body);
      await Promise.all([
        query.refetch(),
        client.invalidateQueries({ queryKey: ["demand", "detail"] }),
        client.invalidateQueries({ queryKey: ["demand", "partnership"] }),
      ]);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Unable to upload document.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function rescan(row: DemandRecord) {
    setBusy(true);
    setError("");
    try {
      await api(`${downloadBase}/${row.id}/rescan`, "POST", {
        version: row.version,
      });
      await query.refetch();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Unable to rescan document.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function download(row: DemandRecord) {
    setError("");
    try {
      await downloadGet(`${downloadBase}/${row.id}/download`);
    } catch (reason) {
      setError(
        reason instanceof ApiError
          ? reason.message
          : "Unable to download document.",
      );
    }
  }
  return (
    <>
      <div className="mb-4 flex justify-end gap-2">
        <Refresh onClick={() => void query.refetch()} />
        {canEdit && (
          <label className="command cursor-pointer">
            <Upload className="h-4 w-4" />
            Upload version
            <input
              className="sr-only"
              type="file"
              accept=".pdf,.docx"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void upload(file);
                event.target.value = "";
              }}
            />
          </label>
        )}
      </div>
      <Feedback pending={query.isPending || busy} error={query.error} />
      {error && (
        <p role="alert" className="mb-3 text-sm text-danger">
          {error}
        </p>
      )}
      {query.data?.map((row) => (
        <div
          className="data-row flex items-center justify-between gap-3"
          key={row.id}
        >
          <div className="min-w-0">
            <p className="break-words text-sm font-medium">
              Version {display(row.version_number)} ·{" "}
              {display(row.original_filename)}
            </p>
            <p className="mt-1 text-xs text-muted">{label(row.scan_status)}</p>
          </div>
          <div className="flex gap-2">
            {canEdit && row.scan_status === "SCANNING" && (
              <button
                className="icon-button"
                title="Retry scan"
                aria-label={`Retry scan for ${display(row.original_filename)}`}
                disabled={busy}
                onClick={() => void rescan(row)}
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            )}
            {canDownload && row.scan_status === "AVAILABLE" && (
              <button
                className="icon-button"
                title="Download"
                aria-label={`Download ${display(row.original_filename)}`}
                onClick={() => void download(row)}
              >
                <Download className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      ))}
      {query.data?.length === 0 && (
        <p className="border-y border-border py-8 text-sm text-muted">
          No document versions recorded
        </p>
      )}
    </>
  );
}
function RelatedVacancies({
  employerId,
  onOpen,
}: {
  employerId: string;
  onOpen: (kind: Kind, id: string) => void;
}) {
  const query = useQuery({
    queryKey: ["demand", "related", employerId],
    queryFn: () =>
      all<DemandRecord>("/vacancies?organization_id=" + employerId),
  });
  return (
    <>
      <Feedback pending={query.isPending} error={query.error} />
      {query.data?.map((row) => (
        <button
          key={row.id}
          className="data-row flex w-full items-center justify-between gap-3 text-left"
          onClick={() => onOpen("vacancies", row.id)}
        >
          <span className="min-w-0 break-words text-sm font-medium">
            {row.title}
          </span>
          <span className="text-xs capitalize text-muted">
            {label(row.status)}
          </span>
        </button>
      ))}
      {query.data?.length === 0 && (
        <p className="py-8 text-sm text-muted">No vacancies recorded</p>
      )}
    </>
  );
}
function Requirements({
  path,
  vacancy,
  canEdit,
  onEditor,
}: {
  path: string;
  vacancy: DemandRecord;
  canEdit: boolean;
  onEditor: (editor: Editor) => void;
}) {
  const client = useQueryClient();
  const [builder, setBuilder] = useState<{ row?: DemandRecord } | null>(null);
  const query = useQuery({
    queryKey: ["demand", "requirements", path],
    queryFn: () => all<DemandRecord>(path),
  });
  const rows = [...(query.data ?? [])].sort(
    (a, b) => Number(a.display_order) - Number(b.display_order),
  );
  const rawEditor = (row?: DemandRecord) =>
    onEditor(
      row
        ? {
            title: "Edit requirement",
            path: "/vacancy-requirements/" + row.id,
            method: "PATCH",
            fields: requirementFields,
            initial: row,
            extra: { version: vacancy.version },
          }
        : {
            title: "New requirement",
            path,
            fields: requirementFields,
            initial: {
              operator: "EQ",
              is_required: true,
              weight: 1,
              display_order: rows.length + 1,
            },
            extra: { version: vacancy.version },
          },
    );
  return (
    <>
      <div className="mb-4 flex justify-end gap-2">
        <Refresh onClick={() => void query.refetch()} />
        {canEdit && (
          <button className="command" onClick={() => setBuilder({})}>
            <Plus className="h-4 w-4" />
            New requirement
          </button>
        )}
      </div>
      {rows.length > 0 && (
        <p className="mb-3 text-xs text-muted">
          Candidate suggestions rank people who meet every required criterion
          first, then by how many weighted criteria they match.
        </p>
      )}
      <Feedback pending={query.isPending} error={query.error} />
      {rows.map((row) => (
        <div
          key={row.id}
          className="data-row flex items-start justify-between gap-4"
        >
          <div className="min-w-0">
            <p className="break-words text-sm font-medium">
              {describeRequirement(row)}
            </p>
            <p className="mt-1 flex flex-wrap gap-2">
              <StatusBadge tone={row.is_required ? "info" : "neutral"}>
                {row.is_required ? "Required" : "Preferred"}
              </StatusBadge>
              <StatusBadge>{importanceLabel(row)} importance</StatusBadge>
              {!toDraft(row) && (
                <StatusBadge tone="warning">Custom criterion</StatusBadge>
              )}
            </p>
          </div>
          {canEdit && (
            <div className="flex shrink-0 gap-1">
              <button
                className="icon-button"
                title="Edit requirement"
                aria-label={"Edit " + describeRequirement(row)}
                onClick={() =>
                  toDraft(row) ? setBuilder({ row }) : rawEditor(row)
                }
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                className="icon-button"
                title="Archive requirement"
                aria-label={"Archive " + describeRequirement(row)}
                onClick={() =>
                  onEditor({
                    title: "Archive requirement",
                    path: "/vacancy-requirements/" + row.id + "/archive",
                    fields: [reasonField],
                    extra: { version: vacancy.version },
                  })
                }
              >
                <Archive className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      ))}
      {query.data?.length === 0 && (
        <p className="py-8 text-sm text-muted">
          No requirements yet. Add the skills, locations or readiness this
          employer needs so candidate suggestions can be ranked.
        </p>
      )}
      {builder && (
        <RequirementBuilder
          createPath={path}
          row={builder.row}
          vacancyVersion={vacancy.version}
          nextOrder={rows.length + 1}
          onClose={() => setBuilder(null)}
          onSaved={async () => {
            setBuilder(null);
            await client.invalidateQueries({ queryKey: ["demand"] });
          }}
          onAdvanced={() => {
            const row = builder.row;
            setBuilder(null);
            rawEditor(row);
          }}
        />
      )}
    </>
  );
}
function History({ path, changes }: { path: string; changes: boolean }) {
  const query = useQuery({
    queryKey: ["demand", "history", path],
    queryFn: () => all<DemandRecord>(path),
  });
  return (
    <>
      <div className="mb-4 flex justify-end">
        <Refresh onClick={() => void query.refetch()} />
      </div>
      <Feedback pending={query.isPending} error={query.error} />
      {query.data
        ?.sort((a, b) =>
          String(b.changed_at ?? b.occurred_at).localeCompare(
            String(a.changed_at ?? a.occurred_at),
          ),
        )
        .map((row) => (
          <div key={row.id} className="data-row min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="break-words text-sm font-medium">
                {changes
                  ? changeLabel(row.field_name)
                  : display(row.event_code)
                      .replaceAll("_", " ")
                      .replace(".", ": ")}
              </p>
              <p className="text-xs text-muted">
                {time(String(row.changed_at ?? row.occurred_at))}
              </p>
            </div>
            {changes && (
              <p className="mt-2 break-words text-sm">
                <span className="text-muted">
                  {changeValue(row.old_value_json, String(row.field_name))}
                </span>{" "}
                <ArrowRight className="inline h-3 w-3" />{" "}
                {changeValue(row.new_value_json, String(row.field_name))}
              </p>
            )}
            {row.reason ? (
              <p className="mt-2 break-words text-sm text-muted">
                {display(row.reason)}
              </p>
            ) : null}
          </div>
        ))}
      {query.data?.length === 0 && (
        <p className="py-8 text-sm text-muted">No history recorded</p>
      )}
    </>
  );
}

function changeLabel(value: unknown) {
  const key = String(value);
  if (key.startsWith("requirement:")) return "Requirement";
  return vacancyFields.find((field) => field.key === key)?.label ?? label(key);
}
function changeValue(value: unknown, field: string): string {
  if (value && typeof value === "object" && "criterion_key" in value) {
    const criterion = value as Record<string, unknown>;
    return (
      label(criterion.criterion_key) +
      " " +
      display(criterion.operator) +
      " " +
      display(criterion.value_json)
    );
  }
  if (field === "status") return label(value);
  if (
    field.startsWith("salary_") &&
    value !== null &&
    value !== "" &&
    Number.isFinite(Number(value))
  ) {
    return Number(value).toLocaleString("en-GH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  return display(value);
}

/** An owner's name from the form's owner options, without another request. */
function ownerName(fields: Field[], row: DemandRecord, key: string): string {
  const value = row[key];
  if (!value) return "Unassigned";
  return (
    fields
      .find((field) => field.key === key)
      ?.options?.find((option) => option.value === String(value))?.label ??
    "Assigned"
  );
}

/** A vacancy's next step from its status, deadline and headcount. */
function VacancyNextStep({ row }: { row: DemandRecord }) {
  const today = new Date().toISOString().slice(0, 10);
  const outstanding = row.headcount?.outstanding ?? 0;
  const deadline = typeof row.deadline === "string" ? row.deadline : null;
  const missing = Array.isArray(row.missing_fields)
    ? (row.missing_fields as string[])
    : [];
  if (
    missing.length &&
    ["DRAFT", "PENDING_CONFIRMATION", "ON_HOLD"].includes(String(row.status))
  )
    return (
      <NextStep
        tone="warning"
        title="Fill in before this vacancy can be activated"
        steps={missing.map((label) => ({
          label: label[0].toUpperCase() + label.slice(1),
        }))}
      >
        Use Edit to add them.
      </NextStep>
    );
  if (row.status === "DRAFT")
    return (
      <NextStep
        tone="info"
        title="Draft: confirm the details, then activate it"
      />
    );
  if (row.status !== "ACTIVE") return null;
  if (deadline && deadline < today && outstanding > 0)
    return (
      <NextStep
        tone="warning"
        title={`Deadline passed (${display(deadline)}) with ${outstanding} ${outstanding === 1 ? "position" : "positions"} still open`}
      >
        Agree a new deadline with the employer, or close the vacancy.
      </NextStep>
    );
  if (outstanding > 0)
    return (
      <NextStep
        tone="info"
        title={`${outstanding} ${outstanding === 1 ? "position" : "positions"} still to fill`}
      >
        Find candidates in the matching pipeline.
      </NextStep>
    );
  return <NextStep tone="ready" title="All positions filled" />;
}

const EMPLOYER_COLUMNS =
  "grid gap-2 lg:grid-cols-[minmax(12rem,2fr)_1fr_1fr_1fr_7rem_7rem_6rem] lg:gap-4";
const VACANCY_COLUMNS =
  "grid gap-2 lg:grid-cols-[minmax(12rem,2fr)_1fr_6rem_7rem_7rem_1fr_6rem] lg:gap-4";

function statusTone(value: unknown): Tone {
  const status = String(value ?? "");
  if (["ACTIVE", "MOU_SIGNED", "FILLED"].includes(status)) return "success";
  if (["MOU_PENDING", "PENDING_CONFIRMATION", "INTERESTED"].includes(status))
    return "warning";
  if (["DECLINED", "CANCELLED", "INACTIVE", "CLOSED"].includes(status))
    return "neutral";
  return "info";
}

const EMPLOYER_SORT = [
  { label: "Employer", key: "name" },
  { label: "Partnership" },
  { label: "Owner" },
  { label: "Sector", key: "sector" },
  { label: "Open vacancies" },
  { label: "Last contact" },
  { label: "Updated", key: "updated" },
];
const VACANCY_SORT = [
  { label: "Vacancy", key: "title" },
  { label: "Status", key: "status" },
  { label: "Priority" },
  { label: "Positions" },
  { label: "Deadline", key: "deadline" },
  { label: "Demand owner" },
  { label: "Updated", key: "updated" },
];
