import { expect, Page, test } from "@playwright/test";
import { expectAccessible } from "./a11y";
import { navigate } from "./navigation";

// Automated WCAG 2.1 A/AA checks for the recruiter and employer surfaces:
// pipeline badges, suggested candidates, the candidate panel, activity logging,
// saved views and their confirmation step.
const password = process.env.HAPPY_E2E_PASSWORD;
test.skip(!password, "Run pnpm verify with the isolated browser API.");

async function login(page: Page, email: string) {
  await page.goto("/");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("navigation", { name: "Account navigation", exact: true }),
  ).toBeVisible();
}

test("pipeline, suggestions and the candidate panel are accessible", async ({
  page,
}, info) => {
  await login(page, "matching@example.org");
  await navigate(page, "Pipeline");
  await expect(
    page.getByRole("heading", { name: "Candidate Pipeline", exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("button", {
        name: "Ama Matching Fixture " + info.project.name,
        exact: false,
      })
      .first(),
  ).toBeVisible();
  await expectAccessible(page);

  await page
    .getByRole("button", { name: "Suggest candidates", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Suggested candidates", exact: true }),
  ).toBeVisible();
  await expectAccessible(page);
  await page
    .getByRole("button", { name: "Close suggestions", exact: true })
    .click();

  await page
    .getByRole("button", {
      name: "Ama Matching Fixture " + info.project.name,
      exact: false,
    })
    .first()
    .click();
  const panel = page.getByRole("dialog", { name: "Candidate", exact: true });
  await expect(panel.getByText("Other vacancies")).toBeVisible();
  await expectAccessible(page);
  await panel.getByRole("button", { name: "Close", exact: true }).click();
  await expect(panel).toHaveCount(0);
});

test("activity logging, saved views and confirmation are accessible", async ({
  page,
}, info) => {
  await login(page, "demand@example.org");
  await navigate(page, "Employers");
  await expect(
    page.getByRole("heading", { name: "Employers", exact: true }),
  ).toBeVisible();

  // Saved views: save the current search, then delete it through the confirmation.
  await page
    .getByRole("textbox", { name: "Search employers", exact: true })
    .fill("Synthetic Browser");
  await page.getByRole("button", { name: "Save view", exact: true }).click();
  const save = page.getByRole("dialog", { name: "Save view", exact: true });
  await expect(save.getByLabel("Name", { exact: true })).toBeFocused();
  await expectAccessible(page);
  await save
    .getByLabel("Name", { exact: true })
    .fill("Accessibility " + info.project.name);
  await save.getByRole("button", { name: "Save", exact: true }).click();
  await expect(save).toHaveCount(0);
  await page
    .getByRole("button", {
      name: "Delete view Accessibility " + info.project.name,
      exact: true,
    })
    .click();
  const confirm = page.getByRole("dialog", {
    name: "Delete view",
    exact: true,
  });
  // A destructive confirmation starts on Cancel, never on Delete.
  await expect(
    confirm.getByRole("button", { name: "Cancel", exact: true }),
  ).toBeFocused();
  await expectAccessible(page);
  await confirm
    .getByRole("button", { name: "Delete view", exact: true })
    .click();
  await expect(confirm).toHaveCount(0);

  // Activity logging on an employer.
  await page
    .getByRole("button", { name: /Synthetic Browser Employer/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Log activity", exact: true }).click();
  const log = page.getByRole("dialog", { name: "Log activity", exact: true });
  await expect(
    log.getByRole("radio", { name: "Call", exact: true }),
  ).toBeVisible();
  await expectAccessible(page);
  await log.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(log).toHaveCount(0);
});
