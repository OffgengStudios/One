import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import type { Field } from "./demand";

export type Option = { value: string; label: string };
export type Locations = {
  regions: Option[];
  districts: Record<string, Option[]>;
};

/** Ghana's regions and districts, loaded once per session. */
export function useLocations() {
  return useQuery({
    queryKey: ["reference", "locations"],
    queryFn: () => api<Locations>("/reference/locations"),
    staleTime: Infinity,
    gcTime: Infinity,
  });
}

const REGION = /(^|_)region(_code)?$/;
const DISTRICT = /(^|_)district(_code)?$/;

export const isRegionField = (key: string) => REGION.test(key);
export const isDistrictField = (key: string) => DISTRICT.test(key);

/** The region field a district field belongs to, e.g. work_district_code ->
 * work_region_code, placement_district -> placement_region. */
export function regionKeyFor(districtKey: string) {
  return districtKey.replace(/district/, "region");
}

/** Keep a stored value that is not in the official list (older free-text
 * entries) as a choice, so editing a record never silently drops it. */
function withCurrent(options: Option[], current: unknown): Option[] {
  const value = typeof current === "string" ? current : "";
  return value && !options.some((option) => option.value === value)
    ? [{ value, label: `${value} (not in the official list)` }, ...options]
    : options;
}

/** Turn region and district fields into dropdowns; the district list follows
 * the chosen region. Without the list (still loading or failed) fields stay
 * as they are, so forms keep working. */
export function locationField(
  field: Field,
  values: Record<string, unknown>,
  locations: Locations | undefined,
): Field & { placeholder?: string; disabled?: boolean } {
  if (!locations) return field;
  if (isRegionField(field.key))
    return {
      ...field,
      type: "select",
      options: withCurrent(locations.regions, values[field.key]),
    };
  if (isDistrictField(field.key)) {
    const region = values[regionKeyFor(field.key)];
    const options =
      typeof region === "string" ? (locations.districts[region] ?? []) : [];
    return {
      ...field,
      type: "select",
      options: withCurrent(options, values[field.key]),
      placeholder: options.length
        ? "Choose a district"
        : "Choose a region first",
      disabled: !options.length && !values[field.key],
    };
  }
  return field;
}
