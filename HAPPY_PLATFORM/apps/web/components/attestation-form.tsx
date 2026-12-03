"use client";

import { CheckCircle2, LoaderCircle } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { api } from "@/lib/api";

type Details = {
  answered: boolean;
  employee: string;
  employer: string | null;
  role: string | null;
  start_date: string | null;
  expires_at: string;
};
type Answer = "RECEIVED" | "NOT_YET" | "LEFT";

const today = () => new Date().toISOString().slice(0, 10);
const day = (value: string | null) =>
  value
    ? new Date(value).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "";

/** The employer's side of the one-time first-pay link: no account, one answer. */
export function AttestationForm({ token }: { token: string }) {
  const [details, setDetails] = useState<Details | null>(null);
  const [problem, setProblem] = useState("");
  const [answer, setAnswer] = useState<Answer | "">("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const path = `/employer-attestations/${encodeURIComponent(token)}`;

  useEffect(() => {
    api<Details>(path)
      .then(setDetails)
      .catch((failure: Error) => setProblem(failure.message));
  }, [path]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await api(path, "POST", {
        response: answer,
        received_date: form.get("received_date") || null,
        approximate_amount: form.get("approximate_amount") || null,
        respondent_name: form.get("respondent_name"),
        comment: form.get("comment") || null,
      });
      setDone(true);
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "That did not work.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-background px-4 py-10 text-foreground">
      <div className="mx-auto w-full max-w-lg">
        <p className="text-sm font-semibold text-primary">HAPPY programme</p>
        <h1 className="mt-1 text-2xl font-semibold">Confirm first pay</h1>
        {!details && !problem && (
          <p role="status" className="mt-6 flex items-center gap-2 text-sm">
            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
            Loading...
          </p>
        )}
        {problem && (
          <p role="alert" className="mt-6 text-sm text-danger">
            {problem} If you still need to answer, ask the HAPPY team for a new
            link.
          </p>
        )}
        {details && (details.answered || done) && (
          <div role="status" className="mt-6 flex items-start gap-3">
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-success"
              aria-hidden="true"
            />
            <p className="text-sm">
              Thank you. Your answer has been sent to the HAPPY team. You can
              close this page.
            </p>
          </div>
        )}
        {details && !details.answered && !done && (
          <form className="mt-6 space-y-5" onSubmit={submit}>
            <p className="text-sm">
              <strong>{details.employee}</strong>
              {details.role ? ` started as ${details.role}` : " started"}
              {details.employer ? ` at ${details.employer}` : ""}
              {details.start_date ? ` on ${day(details.start_date)}` : ""}. Has
              their first pay been made?
            </p>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">
                First pay <span aria-hidden="true">*</span>
              </legend>
              {(
                [
                  ["RECEIVED", "Yes, they have been paid"],
                  ["NOT_YET", "Not yet"],
                  ["LEFT", "They no longer work here"],
                ] as const
              ).map(([value, text]) => (
                <label
                  key={value}
                  className="mb-2 flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-border px-3 text-sm"
                >
                  <input
                    type="radio"
                    name="response"
                    value={value}
                    required
                    checked={answer === value}
                    onChange={() => setAnswer(value)}
                  />
                  {text}
                </label>
              ))}
            </fieldset>
            {answer === "RECEIVED" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm">
                  Date of first pay *
                  <input
                    className="field mt-1 w-full"
                    type="date"
                    name="received_date"
                    required
                    min={details.start_date ?? undefined}
                    max={today()}
                  />
                </label>
                <label className="text-sm">
                  Roughly how much (GHS)
                  <input
                    className="field mt-1 w-full"
                    type="number"
                    name="approximate_amount"
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                  />
                </label>
              </div>
            )}
            <label className="block text-sm">
              Your name *
              <input
                className="field mt-1 w-full"
                name="respondent_name"
                required
                minLength={2}
                maxLength={150}
                autoComplete="name"
              />
            </label>
            <label className="block text-sm">
              Anything we should know
              <textarea
                className="field mt-1 w-full"
                name="comment"
                rows={3}
                maxLength={500}
              />
            </label>
            {error && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}
            <button
              className="command primary w-full justify-center"
              disabled={busy || !answer}
            >
              {busy ? "Sending..." : "Send answer"}
            </button>
            <p className="text-xs text-muted">
              This link works once and expires on {day(details.expires_at)}. The
              HAPPY team uses your answer only to follow up this placement.
            </p>
          </form>
        )}
      </div>
    </main>
  );
}
