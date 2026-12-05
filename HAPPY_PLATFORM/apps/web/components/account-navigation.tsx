"use client";

import { Ellipsis, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { isPlainClick } from "@/lib/route";
import { Dialog } from "./dialog";

type NavigationItem = { id: string; name: string; icon: LucideIcon };

/** Menu groups in programme order: Demand, Supply, Matching, Placement, then the
 * enablers. The signed-in workspace's own group moves to the top. */
const GROUPS: { name: string; workspace?: string; ids: string[] }[] = [
  { name: "", ids: ["work", "tasks", "dashboard"] },
  {
    name: "Management",
    workspace: "MANAGEMENT",
    ids: ["executive", "performance", "reports"],
  },
  { name: "Demand", workspace: "DEMAND", ids: ["employers", "vacancies"] },
  { name: "Supply", workspace: "SUPPLY", ids: ["participants", "training"] },
  { name: "Matching", workspace: "MATCHING", ids: ["pipeline", "interviews"] },
  { name: "Placement", ids: ["placements", "follow-through", "first-income"] },
  {
    name: "M&E",
    workspace: "MERL",
    ids: ["follow-ups", "outcomes", "data-quality"],
  },
  {
    name: "Marketing",
    workspace: "MARKETING",
    ids: ["requests", "campaigns", "impact-stories"],
  },
  {
    name: "Administration",
    ids: ["users", "roles", "intake-operations", "audit"],
  },
  { name: "Account", ids: ["security"] },
];

export function groupNavigation<T extends { id: string }>(
  items: T[],
  workspace: string,
): { name: string; items: T[] }[] {
  const known = new Set(GROUPS.flatMap((group) => group.ids));
  const groups = GROUPS.map((group) => ({
    name: group.name,
    workspace: group.workspace,
    items: group.ids.flatMap((id) => items.filter((item) => item.id === id)),
  }));
  const own = groups.findIndex((group) => group.workspace === workspace);
  if (own > 1) {
    const moved = groups.splice(own, 1);
    // Matching staff also confirm starts and income, so Placement follows them.
    if (workspace === "MATCHING") {
      const placement = groups.findIndex((group) => group.name === "Placement");
      moved.push(...groups.splice(placement, 1));
    }
    groups.splice(1, 0, ...moved);
  }
  const other = items.filter((item) => !known.has(item.id));
  if (other.length)
    groups.push({ name: "Other", workspace: undefined, items: other });
  return groups.filter((group) => group.items.length);
}

export function AccountNavigation({
  items,
  active,
  workspace,
  hrefFor,
  onNavigate,
}: {
  items: NavigationItem[];
  active: string;
  workspace: string;
  hrefFor: (id: string) => string;
  onNavigate: (id: string) => void;
}) {
  const [more, setMore] = useState(false);
  const navigation = useRef<HTMLElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const preferred =
    workspace === "MANAGEMENT"
      ? ["work", "executive", "reports"]
      : workspace === "DEMAND"
        ? ["work", "dashboard", "employers"]
        : workspace === "SUPPLY"
          ? ["work", "dashboard", "participants"]
          : ["work", "vacancies", "participants"];
  const primary = new Set(
    preferred.filter((id) => items.some((item) => item.id === id)),
  );
  const groups = groupNavigation(items, workspace);
  const overflow = items.filter((item) => !primary.has(item.id));
  const overflowGroups = groupNavigation(overflow, workspace);
  const overflowActive = overflow.some((item) => item.id === active);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 768px)");
    const close = () => {
      if (desktop.matches) setMore(false);
    };
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, []);

  useEffect(() => {
    if (wasOpen.current && !more) {
      const target = window.matchMedia("(min-width: 768px)").matches
        ? navigation.current?.querySelector<HTMLElement>(
            '[aria-current="page"]',
          )
        : moreButton.current;
      target?.focus({ preventScroll: true });
    }
    wasOpen.current = more;
  }, [more]);

  function navigate(event: React.MouseEvent, id: string) {
    if (!isPlainClick(event)) return; // new tab or copy link: browser default
    event.preventDefault();
    setMore(false);
    onNavigate(id);
  }

  return (
    <>
      <nav
        ref={navigation}
        aria-label="Account navigation"
        style={{
          gridTemplateColumns: `repeat(${primary.size + 1}, minmax(0, 1fr))`,
        }}
        className="fixed inset-x-0 bottom-0 z-20 grid gap-1 border-t border-border bg-white px-2 pt-2 pb-[calc(8px+env(safe-area-inset-bottom))] md:static md:flex md:flex-col md:border-0 md:p-0"
      >
        {groups.map((group, index) => (
          <div
            key={group.name || "start"}
            role={group.name ? "group" : undefined}
            aria-labelledby={group.name ? `nav-group-${index}` : undefined}
            className="contents md:mb-4 md:block"
          >
            {group.name && (
              <p
                id={`nav-group-${index}`}
                className="nav-group-label hidden px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide md:block"
              >
                {group.name}
              </p>
            )}
            {group.items.map((item) => (
              <a
                key={item.id}
                href={hrefFor(item.id)}
                aria-label={item.name}
                title={item.name}
                aria-current={active === item.id ? "page" : undefined}
                onClick={(event) => navigate(event, item.id)}
                className={
                  "nav-item min-w-0 md:flex md:flex-row md:justify-start md:px-3 md:text-sm " +
                  (primary.has(item.id)
                    ? "min-h-14 flex-col justify-center gap-1 px-1 text-center text-xs md:min-h-10 md:gap-2 "
                    : "hidden ") +
                  (active === item.id ? "active" : "")
                }
              >
                <item.icon
                  aria-hidden="true"
                  className="h-5 w-5 shrink-0 md:h-4 md:w-4"
                />
                <span className="min-w-0 break-words">
                  {item.id === "work" && workspace === "MANAGEMENT" ? (
                    <>
                      <span className="md:hidden">Attention</span>
                      <span className="hidden md:inline">{item.name}</span>
                    </>
                  ) : (
                    item.name
                  )}
                </span>
              </a>
            ))}
          </div>
        ))}
        <button
          ref={moreButton}
          type="button"
          className={
            "nav-item min-h-14 min-w-0 flex-col justify-center gap-1 px-1 text-center text-xs md:hidden " +
            (overflowActive ? "active" : "")
          }
          aria-haspopup="dialog"
          aria-expanded={more}
          onClick={() => setMore(true)}
        >
          <Ellipsis aria-hidden="true" className="h-5 w-5" />
          <span>More</span>
        </button>
      </nav>
      {more && (
        <Dialog title="More" placement="sheet" onClose={() => setMore(false)}>
          <nav
            aria-label="More navigation"
            className="flex flex-col gap-1 px-4 py-3 pb-[calc(12px+env(safe-area-inset-bottom))]"
          >
            {overflowGroups.map((group, index) => (
              <div
                key={group.name || "start"}
                role={group.name ? "group" : undefined}
                aria-labelledby={group.name ? `more-group-${index}` : undefined}
                className="mb-3 flex flex-col gap-1"
              >
                {group.name && (
                  <p
                    id={`more-group-${index}`}
                    className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-muted"
                  >
                    {group.name}
                  </p>
                )}
                {group.items.map((item) => (
                  <a
                    key={item.id}
                    href={hrefFor(item.id)}
                    aria-current={active === item.id ? "page" : undefined}
                    onClick={(event) => navigate(event, item.id)}
                    className={
                      "nav-item min-h-12 " +
                      (active === item.id ? "active" : "")
                    }
                  >
                    <item.icon
                      aria-hidden="true"
                      className="h-5 w-5 shrink-0"
                    />
                    <span className="min-w-0 break-words">{item.name}</span>
                  </a>
                ))}
              </div>
            ))}
          </nav>
        </Dialog>
      )}
    </>
  );
}
