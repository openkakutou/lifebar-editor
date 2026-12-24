import { createVisualProjectConfig } from "@openkakutou/web-ui-kit/testing/visual-preset";
import { defineConfig, devices } from "@playwright/test";

const isCI = Boolean(process.env.CI);

// Served via the plain Vite dev server (`npm run dev`), not a build + `vite
// preview` -- `public/wasm/` (the downloaded lifebar WASM build both the sprite
// browser and the elements editor's sprite picker decode sprites through)
// is served identically either way, and skipping the build removes an
// ordering hazard for no loss of fidelity. See
// .vibe/decisions/011-visual-regression-served-via-vite-dev-not-build-preview.md.
const DEV_SERVER_PORT = 5198;

export default defineConfig({
  ...createVisualProjectConfig({
    testDir: "./tests/visual",
    outputDir: "./test-results",
    use: { baseURL: `http://localhost:${DEV_SERVER_PORT}` },
    // The kit's preset allows 2% of different pixels: a moved panel or a changed
    // toolbar label passed against an old baseline. Two runs of the whole suite in
    // the pinned container differ by 0 pixels, so 0.02% (about 260 pixels at
    // 1440 by 900) leaves room for a font or driver update and still fails a panel
    // moved by 4 pixels.
    expect: {
      toHaveScreenshot: {
        maxDiffPixelRatio: 0.0002,
        // The toolbar's version has a fixed width in a screenshot (a release
        // must not move what is beside it, nor change a baseline).
        stylePath: "./tests/visual/screenshot.css",
      },
    },
  }),
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npm run dev -- --port ${DEV_SERVER_PORT} --strictPort`,
    url: `http://localhost:${DEV_SERVER_PORT}`,
    reuseExistingServer: !isCI,
    timeout: 30_000,
  },
});
