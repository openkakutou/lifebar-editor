// The "Keyboard Shortcuts" section (backlog item 008): a collapsible panel,
// mirroring elements-editor.ts's own section toggle pattern, wrapping
// `web-ui-kit`'s shared `<wuik-shortcuts-panel>` -- the only UI this app
// gives a user to see and rebind its shortcuts, so it needs no more than
// that component itself (fully token-styled, no bespoke CSS needed here).
//
// Starts expanded, unlike this app's other collapsible sections (which
// start collapsed): this is the sole place a brand-new, otherwise invisible
// capability can be discovered. See
// .vibe/decisions/008-remappable-shortcuts-scope-input-guard-and-discoverability.md.
import type {
  ShortcutManager,
  WuikShortcutsPanelElement,
} from "@openkakutou/web-ui-kit";
import { onLocaleChange, t } from "../i18n/i18n.ts";

export interface ShortcutsPanelSectionOptions {
  /** @default true -- see this module's top comment. */
  expanded?: boolean;
}

/**
 * Renders the section and returns the mounted `<wuik-shortcuts-panel>`
 * element itself. `<wuik-shortcuts-panel>`'s own `set manager` unsubscribes
 * from whatever manager it previously held, but only when a *new* value is
 * set on that *same instance* -- it has no `disconnectedCallback` cleanup of
 * its own. A caller that may discard this element later (a re-render
 * upstream replacing `root`'s own ancestor, as `main.ts` does) must set the
 * returned element's `.manager` back to `undefined` first, the same
 * "unbind before discarding" contract `shortcut-label.ts`'s own return value
 * gives its callers -- otherwise the manager keeps the orphaned element
 * reachable, and keeps calling into it, for the rest of the page's life.
 */
export function renderShortcutsPanelSection(
  root: HTMLElement,
  manager: ShortcutManager,
  options: ShortcutsPanelSectionOptions = {},
): WuikShortcutsPanelElement {
  root.replaceChildren();

  const panel = document.createElement("wuik-panel");
  panel.className = "shortcuts-panel-section";

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "shortcuts-panel-section__toggle";
  const expanded = options.expanded ?? true;
  toggle.setAttribute("aria-expanded", String(expanded));

  const label = document.createElement("span");
  label.textContent = t("shortcuts.sectionLabel", "Keyboard Shortcuts");
  toggle.appendChild(label);

  const body = document.createElement("div");
  body.className = "shortcuts-panel-section__body";
  body.hidden = !expanded;

  // No ambient `HTMLElementTagNameMap` entry exists for this custom element
  // (see src/types/web-ui-kit.d.ts) -- cast explicitly to set its `.manager`
  // JS property, the same "as unknown as" shape `wasm/lifebar-bridge.ts` uses.
  const shortcutsPanel = document.createElement(
    "wuik-shortcuts-panel",
  ) as unknown as WuikShortcutsPanelElement;
  shortcutsPanel.manager = manager;
  body.appendChild(shortcutsPanel);

  // The keys of the preview are fixed, so the panel (which lists the
  // rebindable ones) does not show them: they are named under it.
  const fixed = document.createElement("ul");
  fixed.className = "shortcuts-panel-section__fixed";
  body.appendChild(fixed);
  const showFixed = (): void => {
    const texts = [
      t("shortcuts.arrows", "Arrow keys: move the selected element by 1 unit"),
      t("shortcuts.shiftArrows", "Shift + arrow keys: move it by 10 units"),
      t("shortcuts.escape", "Escape: cancel a drag in progress"),
    ];
    fixed.replaceChildren(
      ...texts.map((text) => {
        const item = document.createElement("li");
        item.textContent = text;
        return item;
      }),
    );
  };
  showFixed();

  toggle.addEventListener("click", () => {
    const nowExpanded = body.hidden;
    body.hidden = !nowExpanded;
    toggle.setAttribute("aria-expanded", String(nowExpanded));
  });

  panel.append(toggle, body);
  root.appendChild(panel);

  // This section is only ever mounted once per app session -- one
  // subscription for its whole lifetime never accumulates. Re-translates
  // only the header label in place, leaving `body.hidden` (a manually
  // collapsed/expanded state) untouched. See
  // .vibe/decisions/009-i18n-integration-approach.md.
  onLocaleChange(() => {
    label.textContent = t("shortcuts.sectionLabel", "Keyboard Shortcuts");
    showFixed();
  });

  return shortcutsPanel;
}
