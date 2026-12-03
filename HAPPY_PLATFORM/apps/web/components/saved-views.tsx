"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, LoaderCircle, Save, Share2, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { api } from "@/lib/api";
import { Dialog } from "./dialog";
import { ConfirmDialog } from "./ui/confirm-dialog";

export type ListKey = "employers" | "vacancies" | "participants" | "pipeline";
export type ViewFilters = Record<string, string | boolean>;
type SavedView = {
  id: string;
  name: string;
  filters: ViewFilters;
  shared: boolean;
  mine: boolean;
  owner_name: string | null;
};

/** Drop empty values so a view and the screen compare equal when they show the same list. */
export function cleanFilters(filters: ViewFilters): ViewFilters {
  return Object.fromEntries(
    Object.entries(filters)
      .filter(([, value]) => value !== "" && value !== false && value != null)
      .sort(([a], [b]) => a.localeCompare(b)),
  );
}
const same = (a: ViewFilters, b: ViewFilters) =>
  JSON.stringify(cleanFilters(a)) === JSON.stringify(cleanFilters(b));

export function SavedViews({
  listKey,
  current,
  onApply,
}: {
  listKey: ListKey;
  current: ViewFilters;
  onApply: (filters: ViewFilters) => void;
}) {
  const client = useQueryClient();
  const [selected, setSelected] = useState("");
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const query = useQuery({
    queryKey: ["saved-views", listKey],
    queryFn: () =>
      api<{ items: SavedView[] }>(`/saved-views?list_key=${listKey}`),
  });
  const views = query.data?.items ?? [];
  const mine = views.filter((view) => view.mine);
  const shared = views.filter((view) => !view.mine);
  const active = views.find((view) => view.id === selected);
  const changed = active ? !same(active.filters, current) : false;
  const hasFilters = Object.keys(cleanFilters(current)).length > 0;
  const refresh = () =>
    client.invalidateQueries({ queryKey: ["saved-views", listKey] });
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await work();
      await refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-2 text-sm">
        <Bookmark className="h-4 w-4 text-muted" aria-hidden="true" />
        <span className="sr-only">Saved view</span>
        <select
          className="field max-w-64"
          aria-label="Saved view"
          value={selected}
          onChange={(event) => {
            const view = views.find((item) => item.id === event.target.value);
            setSelected(event.target.value);
            setError("");
            onApply(view ? view.filters : {});
          }}
        >
          <option value="">
            {views.length ? "Saved views" : "No saved views yet"}
          </option>
          {mine.length > 0 && (
            <optgroup label="My views">
              {mine.map((view) => (
                <option key={view.id} value={view.id}>
                  {view.name}
                  {view.shared ? " (shared)" : ""}
                </option>
              ))}
            </optgroup>
          )}
          {shared.length > 0 && (
            <optgroup label="Shared by colleagues">
              {shared.map((view) => (
                <option key={view.id} value={view.id}>
                  {view.name}
                  {view.owner_name ? ` (${view.owner_name})` : ""}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </label>
      {active?.mine && changed && (
        <button
          className="command"
          disabled={busy}
          onClick={() =>
            void run(() =>
              api(`/saved-views/${active.id}`, "PATCH", {
                filters: cleanFilters(current),
              }),
            )
          }
        >
          <Save className="h-4 w-4" /> Update view
        </button>
      )}
      {(!active || changed) && hasFilters && (
        <button
          className="command"
          disabled={busy}
          onClick={() => setSaving(true)}
        >
          <Bookmark className="h-4 w-4" /> Save view
        </button>
      )}
      {active?.mine && (
        <>
          <button
            className="icon-button"
            disabled={busy}
            title={active.shared ? "Stop sharing" : "Share with team"}
            aria-label={
              active.shared ? "Stop sharing view" : "Share view with team"
            }
            aria-pressed={active.shared}
            onClick={() =>
              void run(() =>
                api(`/saved-views/${active.id}`, "PATCH", {
                  shared: !active.shared,
                }),
              )
            }
          >
            <Share2
              className={`h-4 w-4 ${active.shared ? "text-primary" : ""}`}
            />
          </button>
          <button
            className="icon-button"
            disabled={busy}
            title="Delete view"
            aria-label={`Delete view ${active.name}`}
            onClick={() => setDeleting(true)}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="w-full text-sm text-danger">
          {error}
        </p>
      )}
      {deleting && active && (
        <ConfirmDialog
          title="Delete view"
          confirmLabel="Delete view"
          destructive
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            await api(`/saved-views/${active.id}`, "DELETE");
            setDeleting(false);
            setSelected("");
            await refresh();
          }}
        >
          Delete &ldquo;{active.name}&rdquo;?
          {active.shared ? " Colleagues will no longer see it." : ""} The
          records it shows are not affected.
        </ConfirmDialog>
      )}
      {saving && (
        <SaveViewDialog
          listKey={listKey}
          filters={cleanFilters(current)}
          onClose={() => setSaving(false)}
          onSaved={async (id) => {
            setSaving(false);
            await refresh();
            setSelected(id);
          }}
        />
      )}
    </div>
  );
}

function SaveViewDialog({
  listKey,
  filters,
  onClose,
  onSaved,
}: {
  listKey: ListKey;
  filters: ViewFilters;
  onClose: () => void;
  onSaved: (id: string) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [shared, setShared] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const nameField = useRef<HTMLInputElement>(null);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const view = await api<{ id: string }>("/saved-views", "POST", {
        list_key: listKey,
        name,
        filters,
        shared,
      });
      await onSaved(view.id);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save.");
      setSaving(false);
    }
  };
  return (
    <Dialog title="Save view" onClose={onClose} initialFocus={nameField}>
      <form className="space-y-5 p-5" onSubmit={(event) => void submit(event)}>
        <label className="field-label">
          Name
          <input
            className="field"
            value={name}
            maxLength={80}
            required
            ref={nameField}
            disabled={saving}
            placeholder="e.g. Accra hospitality, active"
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={shared}
            disabled={saving}
            onChange={(event) => setShared(event.target.checked)}
          />
          Share with the team
        </label>
        <p className="text-xs text-muted">
          Saves the current search and filters, not the records. Everyone still
          only sees what their role allows.
        </p>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="action-footer">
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
