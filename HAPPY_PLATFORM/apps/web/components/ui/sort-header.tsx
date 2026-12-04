import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";

export type SortColumn = { label: string; key?: string };

/** "name" sorts A-Z, "-name" Z-A, "" keeps the API's default order. */
export function nextSort(current: string, key: string) {
  if (current === key) return "-" + key;
  if (current === "-" + key) return "";
  return key;
}

/** Column headings for a list; sortable ones are buttons that cycle
 * ascending, descending and default order. Hidden on phones, where
 * SortSelect is used instead. */
export function SortHeader({
  columns,
  sort,
  onSort,
  className,
}: {
  columns: SortColumn[];
  sort: string;
  onSort: (sort: string) => void;
  className: string;
}) {
  return (
    <div
      className={
        className +
        " hidden border-b border-border pb-2 text-xs font-medium text-muted lg:grid"
      }
    >
      {columns.map((column) => {
        if (!column.key) return <span key={column.label}>{column.label}</span>;
        const key = column.key;
        const direction =
          sort === key ? "ascending" : sort === "-" + key ? "descending" : null;
        const Icon =
          direction === "ascending"
            ? ArrowUp
            : direction === "descending"
              ? ArrowDown
              : ArrowUpDown;
        return (
          <button
            key={column.label}
            type="button"
            className={
              "flex items-center gap-1 text-left hover:text-primary " +
              (direction ? "text-primary" : "")
            }
            aria-label={
              `Sort by ${column.label}` +
              (direction ? `, currently ${direction}` : "")
            }
            onClick={() => onSort(nextSort(sort, key))}
          >
            {column.label}
            <Icon aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
        );
      })}
    </div>
  );
}

/** The same choices as a select, for phones and keyboard users who prefer it. */
export function SortSelect({
  columns,
  sort,
  onSort,
}: {
  columns: SortColumn[];
  sort: string;
  onSort: (sort: string) => void;
}) {
  const sortable = columns.filter((column) => column.key);
  return (
    <label className="flex items-center gap-2 text-sm lg:hidden">
      Sort by
      <select
        className="field w-auto"
        value={sort}
        onChange={(event) => onSort(event.target.value)}
      >
        <option value="">Default</option>
        {sortable.flatMap((column) => [
          <option key={column.key} value={column.key}>
            {column.label} (A–Z, oldest first)
          </option>,
          <option key={"-" + column.key} value={"-" + column.key}>
            {column.label} (Z–A, newest first)
          </option>,
        ])}
      </select>
    </label>
  );
}
