import { type Locator } from "@playwright/test";

/** Fill every field a vacancy needs before it can be activated. */
export async function fillRequiredVacancyFields(dialog: Locator) {
  await dialog
    .getByLabel("Job description", { exact: true })
    .fill("Synthetic role for browser testing");
  await dialog
    .getByRole("combobox", { name: "Region", exact: true })
    .selectOption("Greater Accra");
  await dialog
    .getByRole("combobox", { name: "District", exact: true })
    .selectOption("Accra Metropolitan");
  await dialog
    .getByLabel("Location (town or community)", { exact: true })
    .fill("Osu");
  const minimum = dialog.getByLabel("Minimum salary", { exact: true });
  if (!(await minimum.inputValue())) await minimum.fill("1500");
  await dialog
    .getByRole("combobox", { name: "Pay frequency", exact: true })
    .selectOption("MONTHLY");
  await dialog
    .getByLabel("Working days", { exact: true })
    .fill("Monday to Friday");
  await dialog.getByLabel("Working hours", { exact: true }).fill("08:00-17:00");
  await dialog
    .getByLabel("Additional benefits (one per line)", { exact: true })
    .fill("Transport allowance");
  await dialog
    .getByRole("combobox", { name: "Demand owner", exact: true })
    .selectOption({ index: 1 });
}
