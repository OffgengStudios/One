"use client";

import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api";

type Item = {
  label: string;
  value: number;
  share?: number | null;
  target: number | string | null;
  gap: number | string | null;
};
type Summary = {
  period: { from: string; to: string };
  indicators: { group: string; items: Item[] }[];
  journey: { stage: string; value: number }[];
  trend: { month: string; onboarded: number; confirmed: number }[];
  quarters: { label: string; from: string; to: string }[];
  notes: string[];
};

const number = (value: number | string | null | undefined) =>
  value === null || value === undefined
    ? "—"
    : Number(value).toLocaleString("en-GB");
const percent = (value: number) =>
  `${Math.round(value * 1000) / 10}%`.replace(".0%", "%");
const monthName = (key: string) => {
  const [year, month] = key.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("en-GB", {
    month: "short",
    year: "2-digit",
  });
};

/** Jobberman's HAPPY indicators, the participant journey and a monthly
 * trend, for one programme quarter or the programme to date. */
export function ExecutiveSummary() {
  const [range, setRange] = useState("");
  const query = useQuery({
    queryKey: ["reporting", "executive", range],
    queryFn: () =>
      api<Summary>(`/reports/executive${range ? `?${range}` : ""}`),
  });
  const data = query.data;
  const find = (group: string, label: string) =>
    data?.indicators
      .find((g) => g.group === group)
      ?.items.find((i) => i.label === label);
  const women = find("Outreach", "Women");
  const headline = [
    { label: "Total outreach", item: find("Outreach", "Total outreach") },
    {
      label: "Women",
      item: women,
      note: women?.share != null ? `${percent(women.share)} of outreach` : "",
    },
    {
      label: "Youth in work",
      item: find("Youth in work", "Youth in work (confirmed)"),
      note: "Confirmed placements of youth",
    },
    {
      label: "Still working",
      item: find("Youth in work", "Still working (no recorded exit)"),
    },
  ];
  return (
    <div className="min-w-0">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Executive summary</h2>
          <p className="mt-1 text-sm text-muted">
            HAPPY indicators as Jobberman reports them, using the DQA
            definitions.
          </p>
        </div>
        <div className="flex items-end gap-2">
          <label className="field-label">
            Period
            <select
              className="field w-auto"
              value={range}
              onChange={(event) => setRange(event.target.value)}
            >
              <option value="">Programme to date</option>
              {data?.quarters.map((quarter) => (
                <option
                  key={quarter.label}
                  value={`date_from=${quarter.from}&date_to=${quarter.to}`}
                >
                  {quarter.label}
                </option>
              ))}
            </select>
          </label>
          <button
            className="icon-button"
            title="Refresh"
            aria-label="Refresh"
            onClick={() => void query.refetch()}
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>
      {query.isPending && (
        <p role="status" className="py-6 text-sm text-muted">
          Loading the summary…
        </p>
      )}
      {query.error && (
        <p role="alert" className="text-sm text-danger">
          {query.error.message}
        </p>
      )}
      {data && (
        <>
          <p className="mb-4 text-xs text-muted">
            {new Date(data.period.from).toLocaleDateString("en-GB")} to{" "}
            {new Date(data.period.to).toLocaleDateString("en-GB")}
          </p>
          <section
            aria-label="Headline figures"
            className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4"
          >
            {headline.map(({ label, item, note }) => (
              <div key={label} className="metric-card">
                <p className="text-sm text-muted">{label}</p>
                <p className="mt-2 font-heading text-3xl font-semibold">
                  {number(item?.value)}
                </p>
                {item?.target != null && (
                  <p className="mt-1 text-xs text-muted">
                    Target {number(item.target)} · gap {number(item.gap)}
                  </p>
                )}
                {note && <p className="mt-1 text-xs text-muted">{note}</p>}
              </div>
            ))}
          </section>

          <div className="mb-6 grid gap-6 xl:grid-cols-2">
            <Journey stages={data.journey} />
            <Trend months={data.trend} />
          </div>

          <section
            aria-label="Indicators"
            className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
          >
            {data.indicators.map((group) => (
              <div
                key={group.group}
                className="rounded-lg border border-border bg-white p-4"
              >
                <h3 className="mb-2 text-sm font-semibold">{group.group}</h3>
                <table className="w-full text-sm">
                  <thead className="sr-only">
                    <tr>
                      <th scope="col">Indicator</th>
                      <th scope="col">Value</th>
                      <th scope="col">Target</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.items.map((item) => (
                      <tr
                        key={item.label}
                        className="border-t border-border first:border-t-0"
                      >
                        <th
                          scope="row"
                          className="py-1.5 pr-3 text-left font-normal"
                        >
                          {item.label}
                        </th>
                        <td className="py-1.5 text-right font-semibold tabular-nums">
                          {number(item.value)}
                        </td>
                        <td className="w-24 py-1.5 text-right text-xs text-muted tabular-nums">
                          {item.target != null
                            ? `of ${number(item.target)}`
                            : ""}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </section>
          <details className="mt-6 text-sm">
            <summary className="cursor-pointer">How these are counted</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
              {data.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </details>
        </>
      )}
    </div>
  );
}

/** Horizontal bars, one hue; each stage shows its count and share of the
 * people registered in the period. */
function Journey({ stages }: { stages: Summary["journey"] }) {
  const first = stages[0]?.value || 0;
  return (
    <section
      aria-labelledby="journey-heading"
      className="rounded-lg border border-border bg-white p-4"
    >
      <h3 id="journey-heading" className="text-sm font-semibold">
        Participant journey
      </h3>
      <p className="mb-3 text-xs text-muted">
        People onboarded in the period, by how far they have got.
      </p>
      <ol className="space-y-2">
        {stages.map((stage) => {
          const share = first ? stage.value / first : 0;
          return (
            <li
              key={stage.stage}
              className="grid grid-cols-[minmax(8rem,11rem)_1fr_4.5rem] items-center gap-3 text-sm"
              title={`${stage.stage}: ${number(stage.value)} (${percent(share)})`}
            >
              <span className="min-w-0">{stage.stage}</span>
              <span
                className="h-3 rounded-r bg-primary-subtle"
                aria-hidden="true"
              >
                <span
                  className="block h-3 rounded-r bg-primary"
                  style={{
                    width: `${Math.max(share * 100, stage.value ? 1 : 0)}%`,
                  }}
                />
              </span>
              <span className="text-right tabular-nums">
                {number(stage.value)}
                <span className="ml-1 text-xs text-muted">
                  {first ? percent(share) : ""}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Two small single-series column charts on their own scales, so neither
 * needs a second axis, plus the numbers as a table. */
function Trend({ months }: { months: Summary["trend"] }) {
  const series = [
    { key: "onboarded" as const, title: "Onboarded per month" },
    { key: "confirmed" as const, title: "Placements confirmed per month" },
  ];
  return (
    <section
      aria-labelledby="trend-heading"
      className="rounded-lg border border-border bg-white p-4"
    >
      <h3 id="trend-heading" className="mb-3 text-sm font-semibold">
        Monthly trend
      </h3>
      <div className="space-y-4">
        {series.map(({ key, title }) => {
          const max = Math.max(1, ...months.map((m) => m[key]));
          return (
            <figure key={key}>
              <figcaption className="mb-1 text-xs text-muted">
                {title}
              </figcaption>
              <div
                className="flex h-24 items-end gap-0.5 border-b border-border"
                aria-hidden="true"
              >
                {months.map((month) => (
                  <div
                    key={month.month}
                    className="group relative flex h-full flex-1 items-end"
                    title={`${monthName(month.month)}: ${number(month[key])}`}
                  >
                    <div
                      className="w-full rounded-t-[4px] bg-primary group-hover:opacity-80"
                      style={{
                        height: `${(month[key] / max) * 100}%`,
                        minHeight: month[key] ? 2 : 0,
                      }}
                    />
                  </div>
                ))}
              </div>
              <div
                className="mt-1 flex justify-between text-[11px] text-muted"
                aria-hidden="true"
              >
                <span>{months[0] ? monthName(months[0].month) : ""}</span>
                <span>
                  {months.length
                    ? monthName(months[months.length - 1].month)
                    : ""}
                </span>
              </div>
            </figure>
          );
        })}
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer">View as table</summary>
        <table className="mt-2 w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th scope="col" className="py-1 font-normal">
                Month
              </th>
              <th scope="col" className="py-1 text-right font-normal">
                Onboarded
              </th>
              <th scope="col" className="py-1 text-right font-normal">
                Confirmed
              </th>
            </tr>
          </thead>
          <tbody>
            {months.map((month) => (
              <tr key={month.month} className="border-t border-border">
                <th scope="row" className="py-1 text-left font-normal">
                  {monthName(month.month)}
                </th>
                <td className="py-1 text-right tabular-nums">
                  {number(month.onboarded)}
                </td>
                <td className="py-1 text-right tabular-nums">
                  {number(month.confirmed)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
