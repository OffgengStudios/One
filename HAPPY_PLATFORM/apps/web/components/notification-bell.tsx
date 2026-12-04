"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Bell } from "lucide-react";
import { useState } from "react";
import { api, Me, time } from "@/lib/api";
import { goTo, recordHref } from "@/lib/route";
import { Dialog } from "./dialog";

type Notice = {
  id: string;
  title: string;
  body: string;
  kind: string;
  entity_type: string | null;
  entity_id: string | null;
  read_at: string | null;
  created_at: string;
  version: number;
};

/** Unread count in the header, and the latest notices with a way to open the
 * record each one is about. Reminders reach staff here, not only in Tasks. */
export function NotificationBell({ user }: { user: Me }) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const query = useQuery({
    queryKey: ["notifications"],
    queryFn: () => api<{ items: Notice[] }>("/notifications?limit=50"),
    refetchInterval: 60_000,
    enabled: user.permissions.includes("notification:view"),
  });
  if (!user.permissions.includes("notification:view")) return null;
  const items = query.data?.items ?? [];
  const unread = items.filter((item) => !item.read_at).length;

  async function openNotice(item: Notice) {
    setError("");
    try {
      if (!item.read_at)
        await api(`/notifications/${item.id}/read`, "POST", {
          version: item.version,
        });
      await client.invalidateQueries({ queryKey: ["notifications"] });
      const href = recordHref(item.entity_type, item.entity_id);
      setOpen(false);
      if (href) goTo(href);
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "That did not work.",
      );
    }
  }

  return (
    <>
      <button
        type="button"
        className="icon-button relative"
        aria-label={
          unread
            ? `Notifications, ${unread} unread`
            : "Notifications, none unread"
        }
        title="Notifications"
        onClick={() => setOpen(true)}
      >
        <Bell aria-hidden="true" className="h-4 w-4" />
        {unread > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-1.5 -top-1.5 min-w-5 rounded-full bg-danger px-1 text-center text-[11px] font-semibold leading-5 text-white"
          >
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && (
        <Dialog title="Notifications" onClose={() => setOpen(false)}>
          <div className="px-5 pb-5">
            {error && (
              <p role="alert" className="mb-3 text-sm text-danger">
                {error}
              </p>
            )}
            {query.isPending && (
              <p role="status" className="py-4 text-sm text-muted">
                Loading...
              </p>
            )}
            {query.isSuccess && items.length === 0 && (
              <p className="py-4 text-sm text-muted">No notifications</p>
            )}
            <ul className="divide-y divide-border">
              {items.slice(0, 10).map((item) => {
                const href = recordHref(item.entity_type, item.entity_id);
                return (
                  <li key={item.id}>
                    <button
                      className="flex w-full items-start justify-between gap-3 py-3 text-left hover:text-primary"
                      onClick={() => void openNotice(item)}
                    >
                      <span className="min-w-0">
                        <span
                          className={
                            "block break-words text-sm " +
                            (item.read_at ? "" : "font-semibold")
                          }
                        >
                          {!item.read_at && (
                            <span className="sr-only">Unread: </span>
                          )}
                          {item.title}
                        </span>
                        <span className="mt-1 block break-words text-sm text-muted">
                          {item.body}
                        </span>
                        <span className="mt-1 block text-xs text-muted">
                          {time(item.created_at)}
                        </span>
                      </span>
                      {href && (
                        <ArrowRight
                          aria-hidden="true"
                          className="mt-1 h-4 w-4 shrink-0"
                        />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
            <button
              className="command mt-3 w-full justify-center"
              onClick={() => {
                setOpen(false);
                goTo("/tasks");
              }}
            >
              All tasks and notifications
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
