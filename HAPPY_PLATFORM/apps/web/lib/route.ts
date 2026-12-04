/** Screen addresses for the staff app: `/{view}`, `/{view}/{record id}` and an
 * optional `?ws=` workspace. One client app reads and writes them, so refresh,
 * Back and shared links land on the same screen. Permissions are still checked
 * by the server and by the screen itself; an address grants nothing. */

/** Views whose second path segment is a record id, and what kind of record. */
export const RECORD_VIEWS: Record<string, string> = {
  participants: "PARTICIPANT",
  placements: "PLACEMENT",
  "first-income": "PLACEMENT",
  "follow-through": "PLACEMENT",
  employers: "ORGANIZATION",
  vacancies: "VACANCY",
  campaigns: "CAMPAIGN",
};

/** The canonical view for each kind of record, used by search and links. */
export const RECORD_HOME: Record<string, string> = {
  PARTICIPANT: "participants",
  PLACEMENT: "placements",
  ORGANIZATION: "employers",
  VACANCY: "vacancies",
  CAMPAIGN: "campaigns",
};

export type Route = { view: string; id: string | null; ws: string | null };
export type OpenRecord = { view: string; id: string };

const SEGMENT = /^[A-Za-z0-9_-]{1,80}$/;

export function readRoute(
  location: Pick<Location, "pathname" | "search">,
): Route {
  const parts = location.pathname.split("/").filter(Boolean);
  const view = parts[0] && SEGMENT.test(parts[0]) ? parts[0] : "work";
  const id =
    parts[1] && RECORD_VIEWS[view] && SEGMENT.test(parts[1]) ? parts[1] : null;
  const ws = new URLSearchParams(location.search).get("ws");
  return {
    view,
    id,
    ws: ws && /^[a-z_]{1,40}$/.test(ws) ? ws.toUpperCase() : null,
  };
}

export function routeHref({ view, id, ws }: Route): string {
  const path = view === "work" && !id ? "/" : `/${view}${id ? "/" + id : ""}`;
  return ws ? `${path}?ws=${ws.toLowerCase()}` : path;
}

/** Tell the app shell a record was opened (id) or closed (null) inside a
 * screen, so the address and history follow. */
export function announceRecord(view: string, id: string | null) {
  window.dispatchEvent(
    new CustomEvent("happy:record", { detail: { view, id } }),
  );
}

/** A plain left click without modifier keys; other clicks keep the browser's
 * own link behaviour (new tab, copy link). */
export function isPlainClick(event: React.MouseEvent) {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

/** Open an in-app address as if the user followed a link: it joins the
 * history, and the app shell shows it (the shell listens for popstate). */
export function goTo(href: string) {
  window.history.pushState(null, "", href);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

/** The in-app address for a record a notification or search result refers
 * to, or null when there is no screen for it. */
export function recordHref(entityType: string | null, id: string | null) {
  if (!entityType) return null;
  if (entityType === "FOLLOW_UP") return "/follow-ups";
  const view = RECORD_HOME[entityType];
  return view && id ? `/${view}/${id}` : null;
}
