import { expect, Page, test } from "@playwright/test";
import { navigate } from "./navigation";

const password = process.env.HAPPY_E2E_PASSWORD;
test.skip(!password, "Run pnpm verify with the isolated browser API.");

async function signIn(page: Page, email = "supply@example.org") {
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

test("screens and records have their own addresses for refresh, Back and shared links", async ({
  page,
  browser,
}, info) => {
  await page.goto("/");
  await signIn(page);
  await expect(
    page.getByRole("heading", { name: "My Work", exact: true }),
  ).toBeVisible();

  // Menu items are real links, so they can be opened in a new tab or copied.
  const participants = page
    .getByRole("navigation", { name: "Account navigation", exact: true })
    .getByRole("link", { name: "Participants", exact: true });
  await expect(participants).toHaveAttribute("href", /^\/participants/);

  await navigate(page, "Participants");
  await expect(page).toHaveURL(/\/participants(\?|$)/);
  await expect(page).toHaveTitle("Participants · HAPPY");
  const name = `Ama Matching Fixture ${info.project.name}`;
  await page.getByRole("textbox", { name: "Search", exact: true }).fill(name);
  await page
    .getByRole("button", { name: new RegExp(name) })
    .first()
    .click();
  await expect(page).toHaveURL(/\/participants\/[0-9a-f-]{36}/);
  const recordUrl = page.url();

  // Refresh keeps the record open.
  await page.reload();
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  await expect(page).toHaveURL(recordUrl);

  // Back returns to the list, Forward to the record.
  await page.goBack();
  await expect(page).toHaveURL(/\/participants(\?|$)/);
  await expect(
    page.getByRole("button", { name: "New participant", exact: true }),
  ).toBeVisible();
  await page.goForward();
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();

  // The record is listed under "Recently opened" in search.
  await page
    .getByRole("button", { name: "Global search", exact: true })
    .click();
  const search = page.getByRole("dialog", { name: "Search", exact: true });
  await expect(
    search
      .getByRole("region", { name: "Recently opened", exact: true })
      .getByRole("button", { name: new RegExp(name) }),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  // The header shows notifications with an unread count in its name.
  await expect(
    page.getByRole("button", { name: /^Notifications, / }),
  ).toBeVisible();

  // A shared link opens the same record after sign-in in a fresh browser.
  const colleague = await browser.newContext();
  const other = await colleague.newPage();
  await other.goto(recordUrl);
  await signIn(other);
  await expect(other.getByRole("heading", { name, exact: true })).toBeVisible();
  await expect(other).toHaveURL(recordUrl);
  await colleague.close();
});

test("the menu is grouped by programme stage with the user's workspace first", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Group headings show in the desktop sidebar.");
  await page.goto("/");
  await signIn(page, "admin@example.org");
  const navigation = page.getByRole("navigation", {
    name: "Account navigation",
    exact: true,
  });
  await expect(navigation).toBeVisible();
  for (const group of ["Demand", "Supply", "Matching", "Placement"])
    await expect(
      navigation.getByRole("group", { name: group, exact: true }),
    ).toBeVisible();
  await expect(
    navigation
      .getByRole("group", { name: "Supply", exact: true })
      .getByRole("link", { name: "Participants", exact: true }),
  ).toBeVisible();

  await page
    .getByRole("combobox", { name: "Workspace", exact: true })
    .selectOption("SUPPLY");
  await expect(page).toHaveURL(/ws=supply/);
  const order = await navigation
    .getByRole("group")
    .evaluateAll((groups) =>
      groups.map(
        (group) =>
          group.getAttribute("aria-labelledby") &&
          group.querySelector("p")?.textContent,
      ),
    );
  expect(order[0]).toBe("Supply");

  // The workspace survives a refresh.
  await page.reload();
  await expect(
    page.getByRole("combobox", { name: "Workspace", exact: true }),
  ).toHaveValue("SUPPLY");
});

test("list columns sort on the server and cycle through both directions", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  await signIn(page, "admin@example.org");
  await navigate(page, "Employers");
  if (isMobile) {
    const select = page.getByRole("combobox", { name: "Sort by" });
    const sorted = page.waitForResponse(
      (response) =>
        response.url().includes("/api/v1/organizations") &&
        response.url().includes("sort=-name"),
    );
    await select.selectOption("-name");
    expect((await sorted).status()).toBe(200);
    return;
  }
  const byName = page.getByRole("button", { name: /^Sort by Employer/ });
  const ascending = page.waitForResponse(
    (response) =>
      response.url().includes("/api/v1/organizations") &&
      /[?&]sort=name(&|$)/.test(response.url()),
  );
  await byName.click();
  expect((await ascending).status()).toBe(200);
  await expect(byName).toHaveAccessibleName(
    "Sort by Employer, currently ascending",
  );
  await byName.click();
  await expect(byName).toHaveAccessibleName(
    "Sort by Employer, currently descending",
  );
  const names = await page
    .locator("main .data-row .font-semibold")
    .allTextContents();
  expect(names).toEqual(
    [...names].sort((a, b) =>
      b.localeCompare(a, "en", { sensitivity: "base" }),
    ),
  );
});
