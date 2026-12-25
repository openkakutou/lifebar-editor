import path from "node:path";
import { waitForVisualReady } from "@openkakutou/web-ui-kit/testing/visual-preset";
import { expect, test } from "@playwright/test";

/**
 * Visual-regression baselines for the launch screen and the workspace (backlog
 * item 015), driven through the app's real folder drop zone against a
 * purpose-authored lifebar folder (the viewer's own fixture, see its header),
 * composed by the real `lifebar` WASM module and painted on the real canvas.
 * See .vibe/decisions/011-visual-regression-served-via-vite-dev-not-build-preview.md
 * for why the app is served by the plain Vite dev server.
 */
const lifebarPackDir = path.resolve(
  import.meta.dirname,
  "fixtures",
  "lifebar-pack",
);

const CANVAS_SELECTOR = ".workspace__stage canvas";

type Page = import("@playwright/test").Page;

/** A cheap fingerprint of what the preview canvas shows, or null while it shows nothing. */
function canvasFingerprint(selector: string): string | null {
  const canvas = document.querySelector<HTMLCanvasElement>(selector);
  const ctx = canvas?.getContext("2d");
  if (!canvas || !ctx) return null;
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let hash = 0;
  let painted = false;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] !== 0) painted = true;
    hash = (hash * 31 + data[i] + data[i + 1] * 3 + data[i + 3] * 7) | 0;
  }
  if (!painted) return null;
  return String(hash);
}

/** Waits for the preview to have painted, then to have come to rest. */
async function waitForPicture(page: Page) {
  await page.waitForFunction(canvasFingerprint, CANVAS_SELECTOR, {
    timeout: 10_000,
  });
  let previous = "";
  await expect
    .poll(
      async () => {
        const current = await page.evaluate(canvasFingerprint, CANVAS_SELECTOR);
        const same = current === previous;
        previous = current ?? "";
        return same;
      },
      { timeout: 15_000, intervals: [500] },
    )
    .toBe(true);
}

async function loadLifebar(page: Page) {
  await page.goto("/");
  await page.setInputFiles(
    'wuik-file-drop-zone input[type="file"]',
    lifebarPackDir,
  );
  await expect(page.locator(CANVAS_SELECTOR)).toBeVisible({ timeout: 20_000 });
  await waitForPicture(page);
}

async function selectElement(page: Page, name: string) {
  await page
    .locator(".elements-list wuik-list-row")
    .filter({ has: page.locator("span", { hasText: name }) })
    .first()
    .click();
}

test.describe("lifebar editor screens", () => {
  test("launch screen matches its baseline", async ({ page }) => {
    await page.goto("/");
    await waitForVisualReady(page);

    await expect(page).toHaveScreenshot("launch-screen.png");
  });

  test("workspace matches its baseline with an element selected and outlined", async ({
    page,
  }) => {
    await loadLifebar(page);
    await selectElement(page, "Lifebar");
    await waitForPicture(page);
    await waitForVisualReady(page);

    await expect(page).toHaveScreenshot("workspace-selected.png");
  });

  test("an edit shows in the preview and in the unsaved mark, and undo takes it back", async ({
    page,
  }) => {
    await loadLifebar(page);
    const unselected = await page.evaluate(canvasFingerprint, CANVAS_SELECTOR);
    await selectElement(page, "Powerbar");
    // The outline is painted a frame after the click, later on a slow machine.
    await expect
      .poll(() => page.evaluate(canvasFingerprint, CANVAS_SELECTOR), {
        timeout: 10_000,
      })
      .not.toBe(unselected);
    const before = await page.evaluate(canvasFingerprint, CANVAS_SELECTOR);
    await expect(page.locator(".workspace__file-state")).toHaveText("Saved");

    await page
      .locator('.fields-panel__group[data-group="bg0"] wuik-list-row')
      .click();
    const field = page
      .locator(
        '.fields-panel__field[label="p1.bg0.scale"] wuik-field-pair input',
      )
      .first();
    await field.fill("3.2");
    await field.press("Tab");

    await expect(page.locator(".workspace__file-state")).toHaveText("Unsaved");
    await expect
      .poll(() => page.evaluate(canvasFingerprint, CANVAS_SELECTOR), {
        timeout: 10_000,
      })
      .not.toBe(before);
    await waitForPicture(page);
    await waitForVisualReady(page);
    await expect(page).toHaveScreenshot("workspace-edited.png");

    await page.locator('wuik-button[data-action="undo"]').click();
    await expect
      .poll(() => page.evaluate(canvasFingerprint, CANVAS_SELECTOR), {
        timeout: 10_000,
      })
      .toBe(before);
  });

  test("a click in the preview selects the element drawn there", async ({
    page,
  }) => {
    await loadLifebar(page);
    const canvas = page.locator(CANVAS_SELECTOR);
    const box = await canvas.boundingBox();
    if (box === null) throw new Error("no canvas");
    // The P1 life bar sits at 12..103, 10..28 of the 320 x 240 view.
    await canvas.click({
      position: { x: box.width * (50 / 320), y: box.height * (20 / 240) },
    });

    await expect(
      page.locator(".workspace__fields .workspace__title"),
    ).toHaveText(/, player 1$/);
  });

  test("dragging an element in the preview moves its pos live, on both sides, one undo step each", async ({
    page,
  }) => {
    await loadLifebar(page);
    const canvas = page.locator(CANVAS_SELECTOR);
    const box = await canvas.boundingBox();
    if (box === null) throw new Error("no canvas");
    const unitsOf = (pixels: number) => Math.round((pixels / box.width) * 320);
    const field = (label: string) =>
      page.locator(`.fields-panel__field[label="${label}"]`);

    // The fixture's life and power bars share their sprites, so the one dragged is the one selected.
    // The P1 life bar sits at 12..103, 10..28 of the 320 x 240 view; the P2 one is its mirror.
    await selectElement(page, "Lifebar");
    const p1 = {
      x: box.x + box.width * (50 / 320),
      y: box.y + box.height * (20 / 240),
    };
    await page.mouse.move(p1.x, p1.y);
    await page.mouse.down();
    await page.mouse.move(p1.x + 64, p1.y + 40, { steps: 8 });
    await expect(field("p1.pos")).toHaveAttribute(
      "value",
      `${12 + unitsOf(64)},${10 + unitsOf(40)}`,
    );
    await page.mouse.up();
    await waitForPicture(page);
    await waitForVisualReady(page);
    await expect(page).toHaveScreenshot("workspace-dragged.png");

    await page.locator('wuik-button[data-action="undo"]').click();
    await expect(field("p1.pos")).toHaveAttribute("value", "12,10");
    await expect(
      page.locator('wuik-button[data-action="undo"]'),
    ).toHaveAttribute("disabled");

    await page
      .locator(".elements-list wuik-list-row")
      .filter({ hasText: "Lifebar" })
      .nth(1)
      .click();
    const p2 = {
      x: box.x + box.width * (270 / 320),
      y: box.y + box.height * (20 / 240),
    };
    await page.mouse.move(p2.x, p2.y);
    await page.mouse.down();
    await page.mouse.move(p2.x - 48, p2.y, { steps: 6 });
    await page.mouse.up();
    await expect(field("p2.pos")).toHaveAttribute(
      "value",
      `${308 - unitsOf(48)},10`,
    );
  });

  test("Escape cancels a drag and the arrows move the selected element by 1 and 10", async ({
    page,
  }) => {
    await loadLifebar(page);
    const canvas = page.locator(CANVAS_SELECTOR);
    const box = await canvas.boundingBox();
    if (box === null) throw new Error("no canvas");
    const field = page.locator('.fields-panel__field[label="p1.pos"]');
    const x = box.x + box.width * (50 / 320);
    const y = box.y + box.height * (20 / 240);

    await selectElement(page, "Lifebar");
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y + 30, { steps: 6 });
    await expect(field).not.toHaveAttribute("value", "12,10");
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await expect(field).toHaveAttribute("value", "12,10");
    await expect(
      page.locator('wuik-button[data-action="undo"]'),
    ).toHaveAttribute("disabled");

    await page.locator(".workspace__stage").focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Shift+ArrowDown");
    await expect(field).toHaveAttribute("value", "13,20");
  });

  test("workspace stays inside the screen at 390 wide, preview first", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loadLifebar(page);
    const canvas = page.locator(CANVAS_SELECTOR);
    const box = await canvas.boundingBox();
    if (box === null) throw new Error("no canvas");
    await canvas.click({
      position: { x: box.width * (50 / 320), y: box.height * (20 / 240) },
    });
    await waitForPicture(page);
    await waitForVisualReady(page);

    const scrollWidth = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(scrollWidth).toBeLessThanOrEqual(390);
    // Two rows of buttons at most: short names, the full ones kept for assistive technology.
    const toolbar = await page.locator(".workspace__toolbar").boundingBox();
    if (toolbar === null) throw new Error("no toolbar");
    expect(toolbar.height).toBeLessThan(110);
    await expect(
      page.locator('wuik-button[data-action="open-lifebar"]'),
    ).toHaveAttribute("aria-label", "Open another lifebar…");
    await expect(page).toHaveScreenshot("workspace-390.png");
  });

  test("sprite browser dialog matches its baseline with real decoded thumbnails", async ({
    page,
  }) => {
    await loadLifebar(page);
    await page.locator('wuik-button[data-action="browse-sprites"]').click();
    const group = page.locator(".sprite-browser__group").first();
    await group.locator(".sprite-browser__group-toggle").click();
    await expect(group.locator(".sprite-browser__skeleton")).toHaveCount(0);
    await expect(group.locator(".sprite-browser__canvas")).toHaveCount(1);
    await waitForVisualReady(page);

    await expect(page).toHaveScreenshot("sprites-dialog.png");
  });
});

test.describe("launch screen in French on a phone", () => {
  test.use({ locale: "fr-FR" });

  test("keeps the button that chooses a folder, inside the screen", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    // The zone is one button for assistive technology; its visible "Choisir un dossier" is drawn inside it.
    const button = page.getByText("Choisir un dossier", { exact: true });
    await expect(button).toBeVisible();
    await expect(button).toBeInViewport({ ratio: 1 });
    const scrollWidth = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(scrollWidth).toBeLessThanOrEqual(390);
  });
});

test.describe("theme", () => {
  test.use({ colorScheme: "light" });

  test("follows the system at first, then the switch, which is remembered", async ({
    page,
  }) => {
    await page.goto("/");
    const theme = () =>
      page.evaluate(() => document.documentElement.dataset.theme);
    expect(await theme()).toBe("light");

    await page.locator("wuik-theme-switch").click();
    expect(await theme()).toBe("dark");

    await page.reload();
    expect(await theme()).toBe("dark");
    await loadLifebar(page);
    await page.locator("wuik-theme-switch").click();
    expect(await theme()).toBe("light");
  });
});

test.describe("elements list and states", () => {
  test("the filter finds an element by name from the keyboard, and the states are a tab beside the fields", async ({
    page,
  }) => {
    await loadLifebar(page);
    const filter = page.locator(".elements-list__filter input");
    await filter.fill("power");
    await expect(page.locator(".elements-list__status")).toHaveText(
      "2 elements match.",
    );
    // The kit's search field has a clear button after the text: one Tab for it, one for the list.
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(
      page.locator(".workspace__fields .workspace__title"),
    ).toHaveText("Powerbar, player 1");

    await page.getByRole("tab", { name: "States to try" }).click();
    await expect(page.locator(".workspace__states-body")).toBeVisible();
    // The most used groups are open, the rest folded.
    await expect(
      page.locator('.state-controls__heading[data-group="life"]'),
    ).toHaveAttribute("expanded");
    await expect(
      page.locator('.state-controls__heading[data-group="timer"]'),
    ).not.toHaveAttribute("expanded");
  });

  test("the preview is the largest thing at 1440 x 900", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await loadLifebar(page);
    const canvas = await page.locator(CANVAS_SELECTOR).boundingBox();
    if (canvas === null) throw new Error("no canvas");
    for (const selector of [".workspace__elements", ".workspace__fields"]) {
      const box = await page.locator(selector).boundingBox();
      if (box === null) throw new Error(`no ${selector}`);
      expect(canvas.width * canvas.height).toBeGreaterThan(
        box.width * box.height,
      );
    }
  });
});

test.describe("messages", () => {
  test("a lifebar without an [Action] section says so and sends no message", async ({
    page,
  }) => {
    await loadLifebar(page);
    await page.getByRole("tab", { name: "States to try" }).click();

    await expect(page.locator(".state-controls__note")).toHaveText(
      "This lifebar has no [Action] section: Ikemen GO shows no message with it.",
    );
    await expect(
      page.locator('[data-control="message-send-0"]'),
    ).toHaveAttribute("disabled");
  });
});

test.describe("states beside the preview", () => {
  async function canvasWidth(page: Page): Promise<number> {
    const box = await page.locator(CANVAS_SELECTOR).last().boundingBox();
    if (box === null) throw new Error("no canvas");
    return box.width;
  }

  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
  ]) {
    test(`changing a state leaves the preview at its size at ${width} px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await loadLifebar(page);
      const before = await canvasWidth(page);

      await page.getByRole("tab", { name: "States to try" }).click();
      await page.locator('[data-control="hit-0"]').click();
      await waitForPicture(page);

      expect(await canvasWidth(page)).toBe(before);
      await expect(page.locator(CANVAS_SELECTOR).last()).toBeInViewport({
        ratio: 1,
      });
    });
  }

  test("the preview stays in sight at 390 px while a state is changed", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loadLifebar(page);
    await page.getByRole("tab", { name: "States to try" }).click();
    const hit = page.locator('[data-control="hit-1"]');
    await hit.scrollIntoViewIfNeeded();
    await hit.click();

    await expect(page.locator(CANVAS_SELECTOR).last()).toBeInViewport({
      ratio: 1,
    });
    await expect(hit).toBeInViewport({ ratio: 1 });
  });
});

test.describe("the toolbar fits", () => {
  const ITEMS = [
    ".workspace__brand",
    ".workspace__file-name",
    ".workspace__file-state",
    'wuik-button[data-action="undo"]',
    'wuik-button[data-action="redo"]',
    'wuik-button[data-action="open-lifebar"]',
    'wuik-button[data-action="save-export"]',
    "wuik-theme-switch",
    'wuik-button[data-action="show-shortcuts"]',
    ".locale-switcher",
  ];

  for (const locale of ["en-US", "fr-FR"]) {
    for (const [width, height] of [
      [1440, 900],
      [1280, 720],
      [1024, 768],
    ]) {
      test(`no two items overlap and the file name stays at ${width} px in ${locale}`, async ({
        browser,
      }) => {
        const context = await browser.newContext({
          locale,
          viewport: { width, height },
        });
        const page = await context.newPage();
        await loadLifebar(page);

        const boxes: {
          selector: string;
          x: number;
          y: number;
          w: number;
          h: number;
        }[] = [];
        for (const selector of ITEMS) {
          const box = await page.locator(selector).first().boundingBox();
          if (box === null) throw new Error(`no ${selector}`);
          boxes.push({
            selector,
            x: box.x,
            y: box.y,
            w: box.width,
            h: box.height,
          });
        }
        for (const [index, a] of boxes.entries()) {
          expect(
            a.x + a.w,
            `${a.selector} inside the page`,
          ).toBeLessThanOrEqual(width);
          for (const b of boxes.slice(index + 1)) {
            const across = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
            const down = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
            expect(
              across > 1 && down > 1,
              `${a.selector} and ${b.selector} overlap`,
            ).toBe(false);
          }
        }
        const name = boxes.find(
          (box) => box.selector === ".workspace__file-name",
        );
        expect(name?.w ?? 0).toBeGreaterThan(30);
        await context.close();
      });
    }
  }
});

test.describe("theme switch follows the starting theme", () => {
  test("says the theme it offers, from the system's or the remembered one, on the launch screen and in the workspace", async ({
    browser,
  }) => {
    const cases: [string, string | null, string][] = [
      ["dark", null, "Switch to light mode"],
      ["light", null, "Switch to dark mode"],
      ["dark", "light", "Switch to dark mode"],
      ["light", "dark", "Switch to light mode"],
    ];
    for (const [scheme, remembered, label] of cases) {
      const context = await browser.newContext({
        colorScheme: scheme as "dark" | "light",
        locale: "en-US",
      });
      const page = await context.newPage();
      if (remembered !== null) {
        await page.addInitScript((value) => {
          window.localStorage.setItem("lifebar-editor-theme", value);
        }, remembered);
      }
      await page.goto("/");
      const offered = () =>
        page.evaluate(
          () =>
            document
              .querySelector("wuik-theme-switch")
              ?.shadowRoot?.querySelector("wuik-button")
              ?.getAttribute("aria-label") ??
            document
              .querySelector("wuik-theme-switch")
              ?.shadowRoot?.querySelector("wuik-button")
              ?.textContent?.trim(),
        );
      expect(await offered(), `${scheme}/${remembered} launch`).toBe(label);
      await loadLifebar(page);
      expect(await offered(), `${scheme}/${remembered} workspace`).toBe(label);
      await context.close();
    }
  });
});

test.describe("sprite picker", () => {
  test("a sprite field shows its sprite and is chosen from a searchable list with pictures, from the keyboard", async ({
    page,
  }) => {
    await loadLifebar(page);
    await selectElement(page, "Lifebar");
    await page
      .locator('.fields-panel__group[data-group="bg0"] wuik-list-row')
      .click();
    const field = page.locator('.fields-panel__field[label="p1.bg0.spr"]');
    await expect(field.locator(".sprite-field__value")).toHaveText(
      "0, 0 (57×103)",
    );
    await expect(field.locator("canvas")).toBeVisible();

    await field
      .locator('wuik-button[data-action="choose-sprite"]')
      .evaluate((button) =>
        button.shadowRoot?.querySelector("button")?.focus(),
      );
    await page.keyboard.press("Enter");
    const dialog = page.locator(".sprite-picker");
    await expect(dialog.locator(".sprite-picker__item")).toHaveCount(2);
    await waitForVisualReady(page);
    await expect(page).toHaveScreenshot("sprite-picker.png");

    await page.keyboard.type("0");
    await expect(dialog.locator(".sprite-picker__status")).toHaveText(
      "1 sprite matches.",
    );
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");

    await expect(dialog).toBeHidden();
    await expect(field.locator(".sprite-field__value")).toHaveText(
      "0, 0 (57×103)",
    );
  });

  test("the fields are grouped by part of the element and folded but the first, a key is added after its neighbours and removed, each with undo", async ({
    page,
  }) => {
    await loadLifebar(page);
    await selectElement(page, "Lifebar");
    const groups = page.locator(".fields-panel__group");
    await expect(groups.first()).toHaveAttribute("data-group", "position");
    await expect(
      page.locator(
        '.fields-panel__group[data-group="position"] .fields-panel__body',
      ),
    ).toBeVisible();
    await expect(
      page.locator(
        '.fields-panel__group[data-group="bg0"] .fields-panel__body',
      ),
    ).toBeHidden();
    await expect(
      page.locator('.fields-panel__field[label="p1.pos"] .field__name'),
    ).toHaveText("Position");
    await expect(
      page.locator('.fields-panel__field[label="p1.pos"] .field__key'),
    ).toHaveText("p1.pos");
    await waitForVisualReady(page);
    await expect(page).toHaveScreenshot("fields-grouped.png");

    await page
      .locator('.fields-panel__group[data-group="bg0"] wuik-list-row')
      .click();
    const added = page.locator('.fields-panel__field[label="p1.bg0.window"]');
    await expect(added).toHaveCount(0);
    await page
      .locator(
        '.fields-panel__group[data-group="bg0"] [data-action="add-entry"] select',
      )
      .selectOption("p1.bg0.window");
    await expect(added).toHaveCount(1);
    await expect(page.locator(".workspace__file-state")).toHaveText("Unsaved");
    // The library draws the lifebar again with the added line, with no complaint.
    await expect(page.getByText("could not be drawn")).toHaveCount(0);
    await waitForPicture(page);
    await waitForVisualReady(page);
    await expect(page).toHaveScreenshot("fields-added.png");

    await page.locator('wuik-button[data-action="undo"]').click();
    await expect(added).toHaveCount(0);
    await expect(page.locator(".workspace__file-state")).toHaveText("Saved");

    const offset = page.locator('.fields-panel__field[label="p1.bg0.offset"]');
    await offset.locator('[data-action="remove-entry"]').click();
    await expect(offset).toHaveCount(0);
    await page.locator('wuik-button[data-action="undo"]').click();
    await expect(offset).toHaveCount(1);
    await expect(page.locator(".workspace__file-state")).toHaveText("Saved");
  });

  test("the fonts tab lists the lifebar's fonts with a sample in their glyphs, a font is chosen from the samples and a font file added, with undo", async ({
    page,
  }) => {
    await loadLifebar(page);
    await page.getByRole("tab", { name: "Fonts" }).click();
    const font = page.locator('.fonts-panel__font[data-font="1"]');
    await expect(font.locator(".fonts-panel__file")).toHaveText("num1.fnt");
    await expect(font.locator(".fonts-panel__usage")).toHaveText(
      "Used by 1 key(s): [Time] counter.font",
    );
    await expect
      .poll(() =>
        font
          .locator("canvas.fonts-panel__sample")
          .first()
          .evaluate((canvas: HTMLCanvasElement) => canvas.width),
      )
      .toBeGreaterThan(50);
    const trueType = page.locator('.fonts-panel__font[data-font="2"]');
    await expect(trueType).toHaveAttribute("data-state", "truetype");
    await expect(trueType.locator(".fonts-panel__state")).toHaveText(
      "A TrueType file named directly: Ikemen GO does not read it that way, so nothing is drawn in the game. Name a font .def (Type = truetype, File = this file) instead. The sample is the browser's drawing of the file.",
    );
    await expect
      .poll(() =>
        trueType
          .locator("canvas.fonts-panel__sample")
          .first()
          .evaluate((canvas: HTMLCanvasElement) => canvas.width),
      )
      .toBeGreaterThan(100);
    await waitForVisualReady(page);
    await expect(page).toHaveScreenshot("fonts-tab.png");

    await page
      .locator('.fonts-panel__add input[type="file"]')
      .setInputFiles(path.join(lifebarPackDir, "num1.fnt"));
    await expect(
      page.locator('.fonts-panel__font[data-font="3"] .fonts-panel__file'),
    ).toHaveText("font/num1.fnt");
    await expect(page.locator(".workspace__file-state")).toHaveText("Unsaved");
    await page.locator('wuik-button[data-action="undo"]').click();
    await expect(page.locator('.fonts-panel__font[data-font="3"]')).toHaveCount(
      0,
    );
    await expect(page.locator(".workspace__file-state")).toHaveText("Saved");
  });

  test("a font field opens the lifebar's fonts with their samples, the field's font marked, and the font picked is written back", async ({
    page,
  }) => {
    await loadLifebar(page);
    await selectElement(page, "Time");
    const headings = page.locator(".fields-panel__group wuik-list-row");
    for (let i = 0; i < (await headings.count()); i += 1) {
      if ((await headings.nth(i).getAttribute("expanded")) === null) {
        await headings.nth(i).click();
      }
    }
    const field = page.locator('.fields-panel__field[label="counter.font"]');
    await expect(field).toHaveAttribute("value", "1,0,0");
    await field.locator('wuik-button[data-action="choose-font"]').click();
    const dialog = page.locator(".font-picker-dialog");
    await expect(dialog.locator(".fonts-panel__font")).toHaveCount(2);
    await expect(
      dialog.locator(".fonts-panel__font[data-current]"),
    ).toHaveAttribute("data-font", "1");
    await expect
      .poll(() =>
        dialog
          .locator(
            '.fonts-panel__font[data-font="1"] canvas.fonts-panel__sample',
          )
          .first()
          .evaluate((canvas: HTMLCanvasElement) => canvas.width),
      )
      .toBeGreaterThan(50);
    await waitForVisualReady(page);
    await expect(page).toHaveScreenshot("font-picker.png");

    await dialog
      .locator(
        '.fonts-panel__font[data-font="2"] wuik-button[data-action="use-font"]',
      )
      .click();
    await expect(dialog).toBeHidden();
    await expect(field).toHaveAttribute("value", "2,0,0");
    await expect(page.locator(".workspace__file-state")).toHaveText("Unsaved");
    await page.locator('wuik-button[data-action="undo"]').click();
    await expect(field).toHaveAttribute("value", "1,0,0");
  });

  for (const [locale, name] of [
    ["en-US", "fonts-tab-390.png"],
    ["fr-FR", "fonts-tab-390-fr.png"],
  ] as const) {
    test(`the fonts tab at 390 px in ${locale} stays inside the screen`, async ({
      browser,
    }) => {
      const context = await browser.newContext({
        locale,
        viewport: { width: 390, height: 844 },
      });
      const page = await context.newPage();
      await loadLifebar(page);
      await page.getByRole("tab", { name: /Fonts|Polices/ }).click();
      await expect(page.locator(".fonts-panel__font").first()).toBeVisible();
      await expect
        .poll(() =>
          page
            .locator(
              '.fonts-panel__font[data-font="1"] canvas.fonts-panel__sample',
            )
            .first()
            .evaluate((canvas: HTMLCanvasElement) => canvas.width),
        )
        .toBeGreaterThan(50);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      await page.locator(".fonts-panel").first().scrollIntoViewIfNeeded();
      await waitForVisualReady(page);
      await expect(page).toHaveScreenshot(name);
      await context.close();
    });
  }

  test("a lifebar with no size of its own is drawn for an assumed screenpack, says so, and the size chosen is kept and said", async ({
    page,
  }) => {
    await page.goto("/");
    await page.setInputFiles(
      'wuik-file-drop-zone input[type="file"]',
      path.join(import.meta.dirname, "fixtures", "lifebar-nosize"),
    );
    await expect(page.locator(CANVAS_SELECTOR)).toBeVisible({
      timeout: 20_000,
    });
    await waitForPicture(page);
    const note = page.locator("[data-note='screenpack']");
    await expect(note).toContainText("assumed to be 320 × 240");
    const choice = page.locator(".workspace__screenpack");
    await expect(choice).toBeVisible();
    await waitForVisualReady(page);
    await expect(page).toHaveScreenshot("screenpack-assumed.png");

    await choice.locator("select").selectOption("1280x720");
    await expect(note).toContainText("1280 × 720, the size you chose");
    await waitForPicture(page);
    await waitForVisualReady(page);
    await expect(page).toHaveScreenshot("screenpack-chosen.png");
  });

  test("the preview draws frames scaled, turned and blended", async ({
    page,
  }) => {
    await page.goto("/");
    await page.setInputFiles(
      'wuik-file-drop-zone input[type="file"]',
      path.join(import.meta.dirname, "fixtures", "lifebar-pack-turned"),
    );
    await expect(page.locator(CANVAS_SELECTOR)).toBeVisible({
      timeout: 20_000,
    });
    await waitForPicture(page);
    await waitForVisualReady(page);
    await expect(page.locator(CANVAS_SELECTOR)).toHaveScreenshot(
      "preview-turned.png",
    );
  });
});
