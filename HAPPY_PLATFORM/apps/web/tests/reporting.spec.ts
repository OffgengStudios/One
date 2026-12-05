import { expect, Page, test } from "@playwright/test";
import { navigate, signOut } from "./navigation";

const password = process.env.HAPPY_E2E_PASSWORD;
test.skip(!password, "Run pnpm verify with the isolated browser API.");

async function login(page: Page, email = "management@example.org") {
  await page.goto("/");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Performance overview", exact: true }),
  ).toBeVisible();
}

test("Management inspects KPI evidence and M&E exports bounded or prepared reports", async ({
  page,
}) => {
  await login(page);
  const confirmed = page.getByRole("button", {
    name: /KPI-PLC-001.*Confirmed placements/s,
  });
  const confirmedCount = Number(
    await confirmed.locator("strong").textContent(),
  );
  expect(confirmedCount).toBeGreaterThanOrEqual(2);
  await confirmed.click();
  await expect(
    page.getByRole("heading", { name: "Confirmed placements", exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/PLC-BROWSER-MERL-/).first()).toBeVisible();

  // Only M&E exports participant data; Management views.
  await navigate(page, "Reports & Targets");
  await expect(
    page.getByRole("button", { name: "Download bounded Confirmed placements" }),
  ).toHaveCount(0);
  await signOut(page);
  await page.getByLabel("Email", { exact: true }).fill("merl@example.org");
  await page.getByLabel("Password", { exact: true }).fill(password!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await navigate(page, "Reports & Targets");
  await expect(
    page.getByRole("heading", { name: "Exportable reports", exact: true }),
  ).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download bounded Confirmed placements" })
    .click();
  const report = await downloadPromise;
  expect(report.suggestedFilename()).toBe("kpi-plc-001.csv");

  await page
    .getByRole("button", { name: "Prepare full Confirmed placements" })
    .click();
  const prepared = page
    .getByRole("heading", { name: "Prepared exports", exact: true })
    .locator("..");
  await expect(prepared.getByText(/succeeded/i)).toBeVisible();
  await expect(
    prepared.getByRole("button", {
      name: "Download prepared KPI-PLC-001",
      exact: true,
    }),
  ).toBeVisible();
});

test("the monthly HAMIS DQA workbook downloads in the official format", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Email", { exact: true }).fill("admin@example.org");
  await page.getByLabel("Password", { exact: true }).fill(password!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Workspace", exact: true })
    .selectOption("MANAGEMENT");
  await navigate(page, "Reports & Targets");
  const panel = page.getByRole("region", {
    name: "Monthly HAMIS DQA workbook",
    exact: true,
  });
  await expect(panel).toBeVisible();
  await panel.getByLabel("Month", { exact: true }).fill("2026-12");
  const downloadPromise = page.waitForEvent("download");
  await panel
    .getByRole("button", { name: "Download DQA workbook", exact: true })
    .click();
  const workbook = await downloadPromise;
  expect(workbook.suggestedFilename()).toBe("happy-dqa-2026-12.xlsx");
  await expect(panel.getByRole("status")).toHaveText(
    "DQA workbook for 2026-12 downloaded.",
  );
});

test("management sees the executive summary with indicators and the journey", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Email", { exact: true }).fill("admin@example.org");
  await page.getByLabel("Password", { exact: true }).fill(password!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Workspace", exact: true })
    .selectOption("MANAGEMENT");
  await navigate(page, "Executive summary");
  await expect(
    page.getByRole("heading", { name: "Executive summary", exact: true }),
  ).toBeVisible();
  const headline = page.getByRole("region", { name: "Headline figures" });
  await expect(headline.getByText("Total outreach")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Participant journey" }),
  ).toBeVisible();
  await expect(
    page.getByRole("rowheader", { name: "New employment", exact: true }),
  ).toBeVisible();
  const period = page.getByRole("combobox", { name: "Period", exact: true });
  const quarter = await period.locator("option").nth(1).getAttribute("value");
  await period.selectOption(quarter!);
  await expect(headline.getByText("Total outreach")).toBeVisible();
  await page.screenshot({
    path: "../../.local/executive-summary.png",
    fullPage: true,
  });
});
