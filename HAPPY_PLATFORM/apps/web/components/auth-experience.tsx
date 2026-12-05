"use client";

import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  ClipboardList,
  FileClock,
  LoaderCircle,
  ListTodo,
  LogIn,
  ShieldCheck,
  Users,
  KeyRound,
  LayoutDashboard,
  Building2,
  BriefcaseBusiness,
  CalendarDays,
  Columns3,
  CircleDollarSign,
  ListChecks,
  MapPinCheck,
  Activity,
  BarChart3,
  ShieldAlert,
  Megaphone,
  Send,
  Sparkles,
  FileChartColumn,
  Target,
  Inbox,
  GraduationCap,
  PieChart,
} from "lucide-react";
import { FormEvent, useEffect, useRef, useState } from "react";
import { api, ApiError, Me } from "@/lib/api";
import { env } from "@/lib/env";
import { IamAdmin } from "./iam-admin";
import { IntakeOperations } from "./intake-operations";
import { SecuritySettings } from "./security-settings";
import { DemandWorkspace } from "./demand-workspace";
import { SupplyWorkspace } from "./supply-workspace";
import { AccountNavigation } from "./account-navigation";
import { ProfileMenu } from "./profile-menu";
import { NotificationBell } from "./notification-bell";
import { clearRecent } from "@/lib/recent";
import { PasswordInput } from "./password-input";
import { GlobalSearch } from "./global-search";
import {
  OpenRecord,
  RECORD_HOME,
  RECORD_VIEWS,
  readRoute,
  Route,
  routeHref,
} from "@/lib/route";
import { QuickAdd, QuickAddKind } from "./quick-add";
import { MatchingWorkspace } from "./matching-workspace";
import { PlacementWorkspace } from "./placement-workspace";
import { MerlWorkspace } from "./merl-workspace";
import { MarketingWorkspace } from "./marketing-workspace";
import { ReportingWorkspace } from "./reporting-workspace";
import { TrainingWorkspace } from "./training-workspace";
import { WorkWorkspace } from "./work-workspace";
import { ExecutiveSummary } from "./executive-summary";

export function AuthExperience() {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  );
  return (
    <QueryClientProvider client={client}>
      <Experience />
    </QueryClientProvider>
  );
}

function Header({
  children,
  compact = false,
}: {
  children?: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <header
      className={
        compact
          ? "sticky top-0 z-10 border-b border-border bg-white/95 backdrop-blur-md"
          : "border-b border-t-2 border-border border-t-primary bg-white"
      }
    >
      <div className="flex min-h-16 items-center justify-between gap-3 px-5 py-3 md:min-h-[70px] md:px-7">
        <div className={"min-w-0 " + (compact ? "md:hidden" : "")}>
          <h1
            aria-label="HAPPY Management Platform"
            className="text-lg font-semibold text-primary sm:text-xl"
          >
            HAPPY
            {compact ? (
              <span className="hidden md:inline"> Management Platform</span>
            ) : (
              " Management Platform"
            )}
          </h1>
          <span className="text-xs capitalize text-muted">
            {env.environment} · v{env.releaseVersion}
          </span>
        </div>
        {children}
      </div>
    </header>
  );
}

function SignIn({ onSuccess }: { onSuccess: () => Promise<unknown> }) {
  const sso = useQuery({
    queryKey: ["sso-config"],
    queryFn: () =>
      api<{ enabled: boolean; provider_name: string }>("/auth/sso/config"),
  });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [mfa, setMfa] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [capsLock, setCapsLock] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await api<{ mfa_required: boolean }>(
        mfa ? "/auth/mfa/verify" : "/auth/login",
        "POST",
        mfa ? { code } : { email, password },
      );
      setPassword("");
      if (result.mfa_required) setMfa(true);
      else await onSuccess();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }
  async function startSso() {
    setBusy(true);
    setError("");
    try {
      const result = await api<{ authorization_url: string }>(
        "/auth/sso/start",
        "POST",
      );
      window.location.assign(result.authorization_url);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Single sign-on failed.",
      );
      setBusy(false);
    }
  }
  const testEnvironment = env.environment !== "production";
  return (
    <main className="grid min-h-screen bg-background lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section
        aria-labelledby="programme-name"
        className="flex flex-col bg-primary px-6 py-8 text-white sm:px-10 lg:min-h-screen lg:px-14 lg:py-16"
      >
        <h1
          id="programme-name"
          className="text-3xl font-bold tracking-tight lg:text-5xl"
        >
          HAPPY
        </h1>
        <span
          aria-hidden="true"
          className="mt-3 block h-1 w-12 rounded-full bg-accent"
        />
        <p className="mt-3 max-w-md text-base text-white/90 lg:text-lg">
          Harnessing Agricultural Productivity and Prosperity for Youth
        </p>
        <div className="mt-12 hidden max-w-md lg:block">
          <p className="text-lg leading-relaxed">
            Dignified work for young people in Ghana&rsquo;s agri-food value
            chains.
          </p>
          <ul aria-label="Value chains" className="mt-6 flex flex-wrap gap-2">
            {["Rice", "Soybean", "Poultry", "Tomato"].map((chain) => (
              <li
                key={chain}
                className="rounded-full border border-white/40 px-3 py-1 text-sm"
              >
                {chain}
              </li>
            ))}
          </ul>
        </div>
        <p className="mt-auto hidden pt-12 text-sm text-white/90 lg:block">
          A Mastercard Foundation initiative in partnership with Agri-Impact.
        </p>
      </section>
      <section className="sign-in-surface flex flex-col px-5 py-10 sm:px-10 lg:justify-center lg:px-16">
        <div className="mx-auto w-full max-w-sm">
          {testEnvironment && (
            <p className="mb-6 inline-flex rounded-full border border-warning bg-warning-subtle px-3 py-1 text-xs font-medium text-warning-foreground">
              Test environment: use synthetic data only
            </p>
          )}
          <h2 className="text-2xl font-semibold">
            {mfa ? "Verify your account" : "Sign in"}
          </h2>
          <p className="mb-7 mt-2 text-sm text-muted">
            {mfa
              ? "Enter the code from your authenticator app."
              : "For authorised HAPPY programme staff. Activity is recorded."}
          </p>
          <form className="space-y-5" onSubmit={submit}>
            {mfa ? (
              <label className="field-label">
                Verification code
                <input
                  className="field"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  required
                  maxLength={128}
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  autoFocus
                />
              </label>
            ) : (
              <>
                <label className="field-label">
                  Email
                  <input
                    className="field"
                    type="email"
                    autoComplete="username"
                    required
                    maxLength={254}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </label>
                <div className="field-label">
                  <label htmlFor="sign-in-password">Password</label>
                  <PasswordInput
                    id="sign-in-password"
                    autoComplete="current-password"
                    required
                    maxLength={128}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    onKeyDown={(event) =>
                      setCapsLock(event.getModifierState("CapsLock"))
                    }
                    onKeyUp={(event) =>
                      setCapsLock(event.getModifierState("CapsLock"))
                    }
                    onBlur={() => setCapsLock(false)}
                    aria-describedby={
                      capsLock ? "caps-lock-warning" : undefined
                    }
                    visibilityDisabled={busy}
                  />
                  {capsLock && (
                    <p
                      id="caps-lock-warning"
                      role="status"
                      className="mt-1 text-xs text-warning-foreground"
                    >
                      Caps Lock is on.
                    </p>
                  )}
                </div>
              </>
            )}
            {error && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}
            <button
              disabled={busy}
              className="command primary w-full"
              type="submit"
            >
              {busy ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              {busy ? "Signing in..." : mfa ? "Verify" : "Sign in"}
            </button>
            {mfa && (
              <button
                className="command w-full"
                type="button"
                onClick={() => {
                  setMfa(false);
                  setCode("");
                  setError("");
                }}
              >
                Back to sign in
              </button>
            )}
          </form>
          {!mfa && sso.data?.enabled && (
            <div className="mt-6 border-t border-border pt-6">
              <button
                className="command w-full"
                disabled={busy}
                type="button"
                onClick={() => void startSso()}
              >
                <ShieldCheck className="h-4 w-4" />
                Sign in with {sso.data.provider_name}
              </button>
            </div>
          )}
          {!mfa && (
            <p className="mt-6 text-sm text-muted">
              Forgot your password? Ask your HAPPY administrator.
            </p>
          )}
          <p className="mt-10 text-xs text-muted lg:hidden">
            A Mastercard Foundation initiative in partnership with Agri-Impact.
          </p>
          <p className="mt-2 text-xs text-muted">
            Version {env.releaseVersion}
          </p>
        </div>
      </section>
    </main>
  );
}

function Experience() {
  const client = useQueryClient();
  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => api<Me>("/auth/me"),
    staleTime: 0,
  });
  const [initial] = useState<Route>(() =>
    typeof window === "undefined"
      ? { view: "work", id: null, ws: null }
      : readRoute(window.location),
  );
  const [view, setView] = useState(initial.view);
  const [navigationVersion, setNavigationVersion] = useState(0);
  const [workspace, setWorkspace] = useState(initial.ws ?? "");
  const [error, setError] = useState("");
  const [record, setRecord] = useState<OpenRecord | null>(
    initial.id ? { view: initial.view, id: initial.id } : null,
  );
  const [create, setCreate] = useState<QuickAddKind | null>(null);
  const content = useRef<HTMLElement>(null);
  useEffect(() => {
    const navigate = (event: Event) => {
      const target = (event as CustomEvent<{ view: string; id?: string }>)
        .detail;
      if (!["participants", "training", "placements"].includes(target.view))
        return;
      setView(target.view);
      setCreate(null);
      setNavigationVersion((value) => value + 1);
      setRecord(target.id ? { view: target.view, id: target.id } : null);
    };
    // A screen opened or closed a record: follow it without remounting.
    const opened = (event: Event) => {
      const target = (event as CustomEvent<{ view: string; id: string | null }>)
        .detail;
      setRecord((current) =>
        target.id
          ? current?.id === target.id && current.view === target.view
            ? current
            : { view: target.view, id: target.id }
          : null,
      );
    };
    // Back and Forward: show whatever the address now says.
    const moved = () => {
      const route = readRoute(window.location);
      setView(route.view);
      if (route.ws) setWorkspace(route.ws);
      setRecord(route.id ? { view: route.view, id: route.id } : null);
      setCreate(null);
      setError("");
      setNavigationVersion((value) => value + 1);
    };
    window.addEventListener("happy:navigate", navigate);
    window.addEventListener("happy:record", opened);
    window.addEventListener("popstate", moved);
    return () => {
      window.removeEventListener("happy:navigate", navigate);
      window.removeEventListener("happy:record", opened);
      window.removeEventListener("popstate", moved);
    };
  }, []);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animation = content.current?.animate(
      [
        { opacity: 0, transform: "translateY(6px)" },
        { opacity: 1, transform: "translateY(0)" },
      ],
      { duration: 260, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const stop = () => {
      if (preference.matches) animation?.cancel();
    };
    preference.addEventListener("change", stop);
    return () => {
      animation?.cancel();
      preference.removeEventListener("change", stop);
    };
  }, [view, workspace, navigationVersion, me.data?.id]);
  useEffect(() => {
    if (record) content.current?.focus({ preventScroll: true });
  }, [record]);
  useEffect(() => {
    const expired = () => {
      clearRecent();
      void client.invalidateQueries({ queryKey: ["me"] });
    };
    window.addEventListener("happy:auth-expired", expired);
    return () => window.removeEventListener("happy:auth-expired", expired);
  }, [client]);
  if (me.isPending)
    return (
      <main>
        <Header />
        <div
          role="status"
          className="flex justify-center gap-2 p-16 text-sm text-muted"
        >
          <LoaderCircle className="h-4 w-4 animate-spin" />
          Loading account...
        </div>
      </main>
    );
  if (!me.data || (me.error instanceof ApiError && me.error.status === 401)) {
    if (me.error instanceof ApiError && me.error.status === 401) {
      return (
        <SignIn
          onSuccess={async () => {
            client.removeQueries();
            // Land on the address that was opened, e.g. a shared link.
            const route = readRoute(window.location);
            setView(route.view);
            setWorkspace(route.ws ?? "");
            setRecord(route.id ? { view: route.view, id: route.id } : null);
            setCreate(null);
            await me.refetch();
          }}
        />
      );
    }
    return (
      <main>
        <Header />
        <section className="mx-auto max-w-md space-y-5 p-8">
          <p role="alert">Unable to reach your account.</p>
          <button className="command" onClick={() => void me.refetch()}>
            Retry
          </button>
        </section>
      </main>
    );
  }
  const user = me.data;
  const selected =
    user.workspaces.find((item) => item.code === workspace) ??
    user.workspaces[0];
  const navigation = [
    {
      id: "work",
      name:
        selected?.code === "MANAGEMENT" ? "Attention & Approvals" : "My Work",
      icon: ClipboardList,
      allowed: true,
    },
    {
      id: "tasks",
      name: "Tasks & Handoffs",
      icon: ListTodo,
      allowed: user.permissions.includes("task:view"),
    },
    {
      id: "dashboard",
      name: "Dashboard",
      icon: LayoutDashboard,
      allowed: [
        "DEMAND",
        "SUPPLY",
        "MATCHING",
        "MERL",
        "MARKETING",
        "MANAGEMENT",
      ].includes(selected?.code ?? ""),
    },
    {
      id: "executive",
      name: "Executive summary",
      icon: PieChart,
      allowed:
        selected?.code === "MANAGEMENT" &&
        user.permissions.includes("report:view"),
    },
    {
      id: "performance",
      name: "Performance",
      icon: Target,
      allowed:
        selected?.code === "MANAGEMENT" &&
        user.permissions.includes("report:view"),
    },
    {
      id: "reports",
      name: "Reports & Targets",
      icon: FileChartColumn,
      // M&E exports participant data (policy approved 5 Dec 2026).
      allowed:
        (selected?.code === "MANAGEMENT" || selected?.code === "MERL") &&
        user.permissions.includes("report:view"),
    },
    {
      id: "requests",
      name: "Marketing Requests",
      icon: Send,
      allowed: user.permissions.includes("marketing_request:view"),
    },
    {
      id: "campaigns",
      name: "Campaigns",
      icon: Megaphone,
      allowed: user.permissions.includes("campaign:view"),
    },
    {
      id: "impact-stories",
      name: "Impact Stories",
      icon: Sparkles,
      allowed: user.permissions.includes("impact_story:view"),
    },
    {
      id: "follow-ups",
      name: "Follow-ups",
      icon: Activity,
      allowed: user.permissions.includes("follow_up:view"),
    },
    {
      id: "outcomes",
      name: "Outcomes",
      icon: BarChart3,
      allowed: user.permissions.includes("outcome:view"),
    },
    {
      id: "data-quality",
      name: "Data Quality",
      icon: ShieldAlert,
      allowed: user.permissions.includes("data_quality:view"),
    },
    {
      id: "pipeline",
      name: "Pipeline",
      icon: Columns3,
      allowed: user.permissions.includes("candidate_pipeline:view"),
    },
    {
      id: "interviews",
      name: "Interviews",
      icon: CalendarDays,
      allowed: user.permissions.includes("interview:view"),
    },
    {
      id: "follow-through",
      name: "Follow-through",
      icon: ListChecks,
      allowed: user.permissions.includes("placement:view"),
    },
    {
      id: "placements",
      name: "Placements",
      icon: MapPinCheck,
      allowed: user.permissions.includes("placement:view"),
    },
    {
      id: "first-income",
      name: "First Income",
      icon: CircleDollarSign,
      allowed: user.permissions.includes("first_income:view"),
    },
    {
      id: "employers",
      name: "Employers",
      icon: Building2,
      allowed: user.permissions.includes("organization:view"),
    },
    {
      id: "vacancies",
      name: "Vacancies",
      icon: BriefcaseBusiness,
      allowed: user.permissions.includes("vacancy:view"),
    },
    {
      id: "training",
      name: "Training",
      icon: GraduationCap,
      allowed: user.permissions.includes("training:view"),
    },
    {
      id: "participants",
      name: "Participants",
      icon: Users,
      allowed: user.permissions.includes("participant:view"),
    },
    {
      id: "security",
      name: "Account security",
      icon: ShieldCheck,
      allowed: true,
    },
    {
      id: "users",
      name: "Accounts",
      icon: Users,
      allowed: user.permissions.includes("user:manage"),
    },
    {
      id: "roles",
      name: "Roles",
      icon: KeyRound,
      allowed: user.permissions.includes("role:manage"),
    },
    {
      id: "intake-operations",
      name: "Integration operations",
      icon: Inbox,
      allowed: user.permissions.includes("integration_event:view"),
    },
    {
      id: "audit",
      name: "Audit history",
      icon: FileClock,
      allowed: user.permissions.includes("audit:view"),
    },
  ].filter((item) => item.allowed);
  const active = navigation.some((item) => item.id === view) ? view : "work";
  async function logout() {
    try {
      await api("/auth/logout", "POST");
      clearRecent();
      setRecord(null);
      setCreate(null);
      client.removeQueries();
      await me.refetch();
      return true;
    } catch (error) {
      setError(error instanceof Error ? error.message : "Sign-out failed.");
      return false;
    }
  }
  const title = navigation.find((item) => item.id === active)?.name;
  const wsCode = user.workspaces.length > 1 ? (selected?.code ?? null) : null;
  // A record is only reflected in the address on a screen this user can open.
  const shown =
    record && navigation.some((item) => item.id === record.view)
      ? record
      : null;
  const href = routeHref({
    view: shown?.view ?? active,
    id: shown?.id ?? null,
    ws: wsCode,
  });
  return (
    <main className="authenticated-shell min-h-screen pb-[calc(80px+env(safe-area-inset-bottom))] md:pb-0">
      <RouteSync
        href={href}
        title={title ? `${title} · HAPPY` : "HAPPY Management Platform"}
      />
      <Header compact>
        <div className="flex min-w-0 flex-1 items-center justify-end gap-3">
          <GlobalSearch
            user={user}
            onOpen={(item) => {
              const home = RECORD_HOME[item.entity_type] ?? "vacancies";
              setView(home);
              setRecord({ view: home, id: item.id });
              setCreate(null);
              setNavigationVersion((value) => value + 1);
              setError("");
            }}
          />
          <NotificationBell user={user} />
          <ProfileMenu
            user={user}
            workspace={selected?.name ?? "No assigned workspace"}
            onLogout={logout}
            onSecurity={() => {
              setView("security");
              setRecord(null);
              setCreate(null);
              setError("");
            }}
          />
        </div>
      </Header>
      <div className="grid min-h-[calc(100vh-70px)] grid-rows-[auto_1fr] md:grid-rows-1">
        <aside className="account-sidebar contents md:fixed md:inset-y-0 md:left-0 md:z-20 md:block md:w-[260px] md:overflow-y-auto md:p-4">
          <div className="mb-6 mt-2 hidden px-1 md:block">
            <h1
              aria-label="HAPPY Management Platform"
              className="text-xl font-bold text-white"
            >
              HAPPY
              <span className="mt-1 block text-xs font-medium">
                Management Platform
              </span>
            </h1>
            <p className="mt-2 text-xs capitalize">
              {env.environment} · v{env.releaseVersion}
            </p>
          </div>
          <div className="border-b border-border bg-white px-5 py-3 md:mb-5 md:rounded-md md:border md:border-white/15 md:bg-white/5 md:p-3">
            {user.workspaces.length > 1 ? (
              <label className="field-label flex-row items-center gap-3 md:flex-col md:items-stretch md:gap-2">
                Workspace
                <select
                  className="field max-w-48 md:max-w-none"
                  value={selected?.code ?? ""}
                  onChange={(event) => {
                    setRecord(null);
                    setCreate(null);
                    setWorkspace(event.target.value);
                  }}
                >
                  {user.workspaces.map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="text-sm font-medium text-primary md:text-white">
                {selected?.name ?? "No assigned workspace"}
              </p>
            )}
          </div>
          <AccountNavigation
            items={navigation}
            active={active}
            workspace={selected?.code ?? ""}
            hrefFor={(id) => routeHref({ view: id, id: null, ws: wsCode })}
            onNavigate={(id) => {
              setView(id);
              setRecord(null);
              setCreate(null);
              setNavigationVersion((value) => value + 1);
              setError("");
            }}
          />
        </aside>
        <section
          ref={content}
          tabIndex={-1}
          aria-label="Workspace content"
          className="min-w-0 px-5 pb-24 pt-7 focus:outline-none md:pb-7 lg:px-8"
        >
          {error && (
            <p role="alert" className="mb-4 text-sm text-danger">
              {error}
            </p>
          )}
          {active === "tasks" && user.permissions.includes("task:view") && (
            <WorkWorkspace user={user} workspace={selected?.code ?? ""} />
          )}
          {active === "work" &&
            ![
              "DEMAND",
              "SUPPLY",
              "MATCHING",
              "MERL",
              "MARKETING",
              "MANAGEMENT",
            ].includes(selected?.code ?? "") && (
              <>
                <h2 className="text-xl font-semibold">{navigation[0].name}</h2>
                <div className="mt-6 flex min-h-48 flex-col items-center justify-center gap-3 border-y border-border text-muted">
                  <ClipboardList className="h-7 w-7" aria-hidden="true" />
                  <p className="text-sm">No assigned tasks</p>
                </div>
              </>
            )}
          {(["employers", "vacancies"].includes(active) ||
            (active === "work" && selected?.code === "DEMAND") ||
            (active === "dashboard" && selected?.code === "DEMAND") ||
            false) && (
            <DemandWorkspace
              key={active + selected?.code + navigationVersion}
              view={active}
              user={user}
              initialCreate={create === active}
              initialSelection={
                record &&
                (record.view === "employers" || record.view === "vacancies")
                  ? { kind: record.view, id: record.id }
                  : null
              }
            />
          )}
          {active === "training" &&
            user.permissions.includes("training:view") && (
              <TrainingWorkspace user={user} />
            )}
          {(active === "participants" ||
            (active === "work" && selected?.code === "SUPPLY") ||
            (active === "dashboard" && selected?.code === "SUPPLY")) &&
            (user.permissions.includes("participant:view") ? (
              <SupplyWorkspace
                key={active + selected?.code + navigationVersion}
                view={active}
                user={user}
                initialCreate={create === "participants"}
                initialIdentifier={
                  record?.view === "participants" ? record.id : null
                }
              />
            ) : (
              <p role="alert" className="text-sm text-danger">
                Participant access is not permitted. Contact an administrator.
              </p>
            ))}
          {(["pipeline", "interviews"].includes(active) ||
            (active === "work" && selected?.code === "MATCHING") ||
            (active === "dashboard" && selected?.code === "MATCHING")) &&
            (user.permissions.includes("candidate_pipeline:view") ? (
              <MatchingWorkspace
                key={active + selected?.code + navigationVersion}
                view={active}
                user={user}
              />
            ) : (
              <p role="alert" className="text-sm text-danger">
                Matching access is not permitted. Contact an administrator.
              </p>
            ))}
          {["placements", "first-income", "follow-through"].includes(active) &&
            (user.permissions.includes("placement:view") ? (
              <PlacementWorkspace
                key={active + selected?.code + navigationVersion}
                view={active}
                user={user}
                initialIdentifier={
                  record && RECORD_VIEWS[record.view] === "PLACEMENT"
                    ? record.id
                    : null
                }
              />
            ) : (
              <p role="alert" className="text-sm text-danger">
                Placement access is not permitted. Contact an administrator.
              </p>
            ))}
          {(["follow-ups", "outcomes", "data-quality"].includes(active) ||
            (active === "work" && selected?.code === "MERL") ||
            (active === "dashboard" && selected?.code === "MERL")) &&
            (user.permissions.includes("follow_up:view") ? (
              <MerlWorkspace
                key={active + selected?.code + navigationVersion}
                view={active}
                user={user}
              />
            ) : (
              <p role="alert" className="text-sm text-danger">
                M&amp;E access is not permitted. Contact an administrator.
              </p>
            ))}
          {(["requests", "campaigns", "impact-stories"].includes(active) ||
            (active === "work" && selected?.code === "MARKETING") ||
            (active === "dashboard" && selected?.code === "MARKETING")) &&
            (user.permissions.includes("marketing_request:view") ||
            user.permissions.includes("campaign:view") ? (
              <MarketingWorkspace
                key={active + selected?.code + navigationVersion}
                view={active}
                user={user}
                initialIdentifier={
                  record?.view === "campaigns" ? record.id : null
                }
              />
            ) : (
              <p role="alert" className="text-sm text-danger">
                Marketing access is not permitted. Contact an administrator.
              </p>
            ))}
          {(["performance", "reports"].includes(active) ||
            (active === "work" && selected?.code === "MANAGEMENT") ||
            (active === "dashboard" && selected?.code === "MANAGEMENT")) &&
            (user.permissions.includes("report:view") ? (
              <ReportingWorkspace
                key={active + selected?.code + navigationVersion}
                view={active}
                user={user}
              />
            ) : (
              <p role="alert" className="text-sm text-danger">
                Reporting access is not permitted. Contact an administrator.
              </p>
            ))}
          {active === "executive" &&
            user.permissions.includes("report:view") && <ExecutiveSummary />}
          {active === "security" && (
            <SecuritySettings user={user} onRefresh={() => me.refetch()} />
          )}
          {active === "intake-operations" &&
            user.permissions.includes("integration_event:view") && (
              <IntakeOperations user={user} />
            )}
          {["users", "roles", "audit"].includes(active) && (
            <IamAdmin key={active} view={active} user={user} />
          )}
        </section>
      </div>
      <QuickAdd
        user={user}
        workspace={selected?.code ?? ""}
        onDesktop={() => content.current?.focus({ preventScroll: true })}
        onCreate={(kind) => {
          setView(kind);
          setRecord(null);
          setCreate(kind);
          setNavigationVersion((value) => value + 1);
          setError("");
        }}
      />
    </main>
  );
}

/** Keep the address bar and history in step with the screen. The first sync
 * replaces (so landing on "/" adds no extra Back step); later ones push. Back
 * and Forward set the screen from the address, so they never push again. */
function RouteSync({ href, title }: { href: string; title: string }) {
  const first = useRef(true);
  useEffect(() => {
    const current = window.location.pathname + window.location.search;
    if (current !== href) {
      if (first.current) window.history.replaceState(null, "", href);
      else window.history.pushState(null, "", href);
    }
    first.current = false;
  }, [href]);
  useEffect(() => {
    document.title = title;
  }, [title]);
  return null;
}
