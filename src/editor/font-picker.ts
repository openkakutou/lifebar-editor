// The choice of a font for a font field (`p1.name.font = 3,0,1`): the lifebar's
// own fonts, each with the sample drawn in its glyphs (see `fonts-panel.ts`),
// in a dialog, so a creator picks "font 3" by what it looks like.
import { t } from "../i18n/i18n.ts";
import { type FontsPanelOptions, renderFontsPanel } from "./fonts-panel.ts";

export interface FontPickerRequest {
  /** The key of the field, named in the dialog's heading. */
  key: string;
  /** The font the field holds, marked in the list. */
  current: number | null;
  onPick(font: number): void;
}

export interface FontPicker {
  open(request: FontPickerRequest): void;
}

/** What the list needs of the open lifebar, asked afresh at each opening. */
export type FontPickerData = Pick<
  FontsPanelOptions,
  | "document"
  | "problems"
  | "drawn"
  | "drawSample"
  | "drawTrueType"
  | "folderFonts"
  | "trueTypeFiles"
>;

export function createFontPicker(options: {
  data(): FontPickerData | null;
}): FontPicker {
  let dialog: HTMLElement | null = null;
  let heading: HTMLElement | null = null;
  let body: HTMLElement | null = null;

  function dialogOf(): {
    dialog: HTMLElement;
    heading: HTMLElement;
    body: HTMLElement;
  } {
    if (dialog !== null && heading !== null && body !== null) {
      return { dialog, heading, body };
    }
    dialog = document.createElement("wuik-dialog");
    dialog.className = "font-picker-dialog";
    heading = document.createElement("span");
    heading.slot = "heading";
    body = document.createElement("div");
    body.className = "font-picker";
    dialog.append(heading, body);
    document.body.appendChild(dialog);
    return { dialog, heading, body };
  }

  return {
    open(request) {
      const parts = dialogOf();
      parts.heading.textContent = t(
        "fonts.pickHeading",
        "Choose a font for {{key}}",
        { key: request.key },
      );
      const data = options.data();
      if (data === null) return;
      renderFontsPanel(parts.body, {
        ...data,
        mode: "pick",
        current: request.current ?? undefined,
        onPick: (font) => {
          parts.dialog.toggleAttribute("open", false);
          request.onPick(font);
        },
      });
      parts.dialog.toggleAttribute("open", true);
    },
  };
}
