// A toolbar button's name on a window as narrow as a phone: a short visible
// one (or one glyph), the full name kept for assistive technology. The same
// rule as `character-editor` v0.21.0's toolbar.

/** A window as narrow as a phone. */
export const COMPACT_QUERY = "(max-width: 40rem)";

export interface CompactLabel {
  full: string;
  short: string;
  /** The short name is one glyph: the button is an icon button while compact. */
  icon?: boolean;
}

/** Whether the window is as narrow as a phone now. */
export function isCompact(): boolean {
  return window.matchMedia?.(COMPACT_QUERY).matches ?? false;
}

export function setCompactLabel(
  button: HTMLElement,
  label: CompactLabel,
  compact: boolean,
): void {
  if (compact) {
    button.textContent = label.short;
    button.setAttribute("aria-label", label.full);
    button.toggleAttribute("icon", label.icon === true);
    return;
  }
  button.textContent = label.full;
  button.removeAttribute("aria-label");
  button.removeAttribute("icon");
}
