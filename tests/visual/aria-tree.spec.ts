import path from "node:path";
import { waitForVisualReady } from "@openkakutou/web-ui-kit/testing/visual-preset";
import { expect, test } from "@playwright/test";

/**
 * What a screen reader is given: the accessibility tree Chromium builds for
 * each section of the workspace (Playwright's `ariaSnapshot`: role, accessible
 * name, state), kept as a YAML file per section, as web-ui-kit's own
 * tests/visual/aria-tree.spec.ts. A name that disappears, a role that changes
 * or a state that is no longer exposed shows up as a diff here, which no
 * screenshot and no jsdom test can see. The files are made in the pinned
 * container like the baselines (`--update-snapshots`), and read.
 */
const lifebarPackDir = path.resolve(
  import.meta.dirname,
  "fixtures",
  "lifebar-pack",
);
const CANVAS = ".workspace__stage canvas";

type Page = import("@playwright/test").Page;

async function loadLifebar(page: Page) {
  await page.goto("/");
  await page.setInputFiles(
    'wuik-file-drop-zone input[type="file"]',
    lifebarPackDir,
  );
  await expect(page.locator(CANVAS)).toBeVisible({ timeout: 20_000 });
  await waitForVisualReady(page);
}

async function selectElement(page: Page, name: string) {
  await page
    .locator(".elements-list wuik-list-row")
    .filter({ has: page.locator("span", { hasText: name }) })
    .first()
    .click();
}

test("the launch screen has the accessibility tree its snapshot says", async ({
  page,
}) => {
  await page.goto("/");
  await waitForVisualReady(page);
  await expect(page.locator("body")).toMatchAriaSnapshot({
    name: "launch-screen.aria.yml",
  });
});

test.describe("the workspace", () => {
  test.beforeEach(async ({ page }) => {
    await loadLifebar(page);
  });

  test("the toolbar", async ({ page }) => {
    await expect(page.locator('[slot="toolbar"]')).toMatchAriaSnapshot({
      name: "toolbar.aria.yml",
    });
  });

  test("the elements pane", async ({ page }) => {
    await expect(page.locator(".workspace__elements")).toMatchAriaSnapshot({
      name: "elements.aria.yml",
    });
  });

  test("the preview pane", async ({ page }) => {
    await expect(page.locator(".workspace__preview")).toMatchAriaSnapshot({
      name: "preview.aria.yml",
    });
  });

  test("the fields of an element", async ({ page }) => {
    await selectElement(page, "Lifebar");
    await expect(page.locator(".workspace__fields")).toMatchAriaSnapshot({
      name: "fields.aria.yml",
    });
  });

  test("the states to try", async ({ page }) => {
    await page.getByRole("tab", { name: "States to try" }).click();
    await expect(page.locator(".workspace__fields")).toMatchAriaSnapshot({
      name: "states.aria.yml",
    });
  });

  test("the fonts", async ({ page }) => {
    await page.getByRole("tab", { name: "Fonts" }).click();
    await expect(page.locator(".fonts-panel").first()).toBeVisible();
    await expect(page.locator(".workspace__fields")).toMatchAriaSnapshot({
      name: "fonts.aria.yml",
    });
  });

  test("the sprite picker dialog", async ({ page }) => {
    await selectElement(page, "Lifebar");
    await page
      .locator('.fields-panel__group[data-group="bg0"] wuik-list-row')
      .click();
    await page
      .locator(
        '.fields-panel__field[label="p1.bg0.spr"] wuik-button[data-action="choose-sprite"]',
      )
      .click();
    await expect(page.locator(".sprite-picker__item").first()).toBeVisible();
    await expect(page.locator(".sprite-picker-dialog")).toMatchAriaSnapshot({
      name: "sprite-picker.aria.yml",
    });
  });

  test("the font picker dialog", async ({ page }) => {
    await selectElement(page, "Time");
    const headings = page.locator(".fields-panel__group wuik-list-row");
    for (let i = 0; i < (await headings.count()); i += 1) {
      if ((await headings.nth(i).getAttribute("expanded")) === null) {
        await headings.nth(i).click();
      }
    }
    await page
      .locator(
        '.fields-panel__field[label="counter.font"] wuik-button[data-action="choose-font"]',
      )
      .click();
    await expect(
      page.locator(".font-picker-dialog .fonts-panel__font").first(),
    ).toBeVisible();
    await expect(page.locator(".font-picker-dialog")).toMatchAriaSnapshot({
      name: "font-picker.aria.yml",
    });
  });
});
