"use client";

import { LoaderCircle } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Dialog } from "../dialog";

/**
 * The app's own confirmation step, replacing the browser's confirm() box so it
 * matches the design, reports failures inline and works with assistive technology.
 * Focus starts on Cancel so a stray Enter never confirms a destructive action.
 */
export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  destructive = false,
  onConfirm,
  onClose,
}: {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<void> | void;
  onClose: () => void;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const confirm = async () => {
    setBusy(true);
    setError("");
    try {
      await onConfirm();
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "That did not work.",
      );
      setBusy(false);
    }
  };
  return (
    <Dialog title={title} onClose={onClose} initialFocus={cancel}>
      <div className="space-y-4 p-5">
        <div className="text-sm">{children}</div>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="action-footer">
          <button
            ref={cancel}
            type="button"
            className="command"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className={`command ${destructive ? "danger" : "primary"}`}
            disabled={busy}
            onClick={() => void confirm()}
          >
            {busy && <LoaderCircle className="h-4 w-4 animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
