// The panel that makes a sprite sheet from pictures, or adds pictures to one:
// the person chooses PNG files, each gets a group and an image number
// (proposed, editable) and an axis (a click on the picture, or two numbers),
// and the sheet is made from them. The pixels come from `decode`, the browser's
// canvas in the app. Nothing here writes the sheet: `onMake` gets the pictures.
import {
  type Picture,
  duplicateKeys,
  proposeKeys,
} from "../editor/sheet-from-pictures.ts";
import { t } from "../i18n/i18n.ts";

export interface DecodedPicture {
  width: number;
  height: number;
  /** Straight-alpha RGBA, the transparency of the PNG. */
  rgba: Uint8Array;
  /** A URL the browser can show the picture from, for the axis to be clicked on. */
  url: string;
}

export interface PicturesPanelOptions {
  /** The sprites the sheet has: the proposals avoid their groups, a repeat is told. */
  existing: readonly { group: number; image: number }[];
  /** Whether the sheet exists: the button says "Add to the sheet" rather than "Make the sheet". */
  hasSheet: boolean;
  decode(file: File): Promise<DecodedPicture>;
  onMake(pictures: Picture[]): void;
}

interface Row {
  picture: Picture;
  url: string;
}

/** A pair of whole numbers, named once, as the kit draws them. */
function numberPair(
  label: string,
  names: [string, string],
  values: [number, number],
  action: string,
  onChange: (values: [number, number]) => void,
): HTMLElement {
  const pair = document.createElement("wuik-field-pair");
  pair.setAttribute("label", label);
  pair.setAttribute("first-label", names[0]);
  pair.setAttribute("second-label", names[1]);
  pair.setAttribute("first", String(values[0]));
  pair.setAttribute("second", String(values[1]));
  pair.dataset.action = action;
  pair.addEventListener("wuik-change", (event) => {
    const given = (event as CustomEvent<{ first: string; second: string }>)
      .detail;
    const first = Number.parseInt(given.first, 10);
    const second = Number.parseInt(given.second, 10);
    if (Number.isInteger(first) && Number.isInteger(second)) {
      onChange([first, second]);
    }
  });
  return pair;
}

/** How many times a picture is shown larger so its pixels can be told apart and clicked: whole, 1 to 8, in 320 x 96. */
export function zoomOf(width: number, height: number): number {
  return Math.min(
    8,
    Math.max(1, Math.floor(Math.min(320 / width, 96 / height))),
  );
}

/** Renders the panel into `root`, replacing what it held. */
export function renderPicturesPanel(
  root: HTMLElement,
  options: PicturesPanelOptions,
): void {
  root.replaceChildren();
  const rows: Row[] = [];
  const list = document.createElement("div");
  list.className = "pictures-panel__list";
  const status = document.createElement("p");
  status.className = "pictures-panel__status";
  status.setAttribute("role", "status");
  const make = document.createElement("wuik-button");
  make.dataset.action = "make-sheet";
  make.setAttribute("variant", "primary");
  make.textContent = options.hasSheet
    ? t("pictures.add", "Add to the sheet")
    : t("pictures.make", "Make the sheet");
  make.toggleAttribute("disabled", true);

  const input = document.createElement("wuik-file-button");
  input.setAttribute("accept", "image/png");
  input.setAttribute("multiple", "");
  input.setAttribute("variant", "secondary");
  input.dataset.action = "picture-files";
  input.textContent = t("pictures.choose", "Choose PNG files…");
  const hint = document.createElement("p");
  hint.className = "pictures-panel__hint";
  hint.textContent = t(
    "pictures.hint",
    "Choose PNG files. Each becomes a sprite: give it a group and an image number, and click the picture where its axis is (the point that stands on the element's position). The transparency of the PNG is kept.",
  );

  function check(): void {
    const pictures = rows.map((row) => row.picture);
    const repeated = duplicateKeys(options.existing, pictures);
    status.textContent =
      repeated.length === 0
        ? ""
        : t("pictures.repeated", "Group and image already taken: {{keys}}", {
            keys: repeated.join("; "),
          });
    make.toggleAttribute(
      "disabled",
      pictures.length === 0 || repeated.length > 0,
    );
  }

  /** The mark is the picture pixel the axis is on, outlined, with a line across the picture through it, at the picture's zoom. */
  function marker(row: Row, stage: HTMLElement): void {
    const zoom = zoomOf(row.picture.width, row.picture.height);
    const [x, y] = row.picture.axis;
    const place = (
      part: string,
      left: number,
      top: number,
      w: number,
      h: number,
    ) => {
      const element = stage.querySelector<HTMLElement>(
        `.pictures-panel__axis-${part}`,
      );
      if (element === null) return;
      element.style.left = `${left}px`;
      element.style.top = `${top}px`;
      element.style.width = `${w}px`;
      element.style.height = `${h}px`;
    };
    place("pixel", x * zoom, y * zoom, zoom, zoom);
    place(
      "row",
      0,
      y * zoom + Math.floor(zoom / 2),
      row.picture.width * zoom,
      1,
    );
    place(
      "column",
      x * zoom + Math.floor(zoom / 2),
      0,
      1,
      row.picture.height * zoom,
    );
  }

  function addRow(row: Row): void {
    const { picture } = row;
    const zoom = zoomOf(picture.width, picture.height);
    const item = document.createElement("section");
    item.className = "pictures-panel__row";
    item.dataset.picture = picture.name;
    const stage = document.createElement("div");
    stage.className = "pictures-panel__stage";
    const image = document.createElement("img");
    image.src = row.url;
    image.alt = picture.name;
    image.className = "pictures-panel__image";
    image.dataset.action = "pick-axis";
    image.style.width = `${picture.width * zoom}px`;
    image.style.height = `${picture.height * zoom}px`;
    for (const part of ["row", "column", "pixel"]) {
      const mark = document.createElement("span");
      mark.className = `pictures-panel__axis pictures-panel__axis-${part}`;
      stage.appendChild(mark);
    }
    stage.prepend(image);
    marker(row, stage);
    const fields = document.createElement("div");
    fields.className = "pictures-panel__fields";
    const name = document.createElement("strong");
    name.textContent = `${picture.name} (${picture.width}×${picture.height})`;
    const keys = numberPair(
      t("pictures.key", "Group and image"),
      [t("pictures.group", "Group"), t("pictures.image", "Image")],
      [picture.group, picture.image],
      "key",
      ([group, number]) => {
        picture.group = group;
        picture.image = number;
        check();
      },
    );
    const axis = numberPair(
      t("pictures.axis", "Axis"),
      ["x", "y"],
      [picture.axis[0], picture.axis[1]],
      "axis",
      ([x, y]) => {
        picture.axis = [x, y];
        marker(row, stage);
      },
    );
    fields.append(name, keys, axis);
    image.addEventListener("click", (event) => {
      const box = image.getBoundingClientRect();
      const scale = box.width > 0 ? box.width / picture.width : 1;
      const x = Math.floor((event.clientX - box.left) / scale);
      const y = Math.floor((event.clientY - box.top) / scale);
      picture.axis = [
        Math.min(Math.max(x, 0), picture.width - 1),
        Math.min(Math.max(y, 0), picture.height - 1),
      ];
      axis.setAttribute("first", String(picture.axis[0]));
      axis.setAttribute("second", String(picture.axis[1]));
      marker(row, stage);
    });
    item.append(stage, fields);
    list.appendChild(item);
  }

  input.addEventListener("wuik-files-selected", async (event) => {
    const files = (event as CustomEvent<{ files: File[] }>).detail.files;
    const decoded: { file: File; picture: DecodedPicture }[] = [];
    for (const file of files) {
      try {
        decoded.push({ file, picture: await options.decode(file) });
      } catch {
        status.textContent = t(
          "pictures.unreadable",
          "{{name}} is not a picture the browser reads.",
          { name: file.name },
        );
      }
    }
    const keys = proposeKeys(
      [...options.existing, ...rows.map((row) => row.picture)],
      decoded.length,
    );
    decoded.forEach(({ file, picture }, index) => {
      const row: Row = {
        url: picture.url,
        picture: {
          name: file.name,
          width: picture.width,
          height: picture.height,
          rgba: picture.rgba,
          group: keys[index].group,
          image: keys[index].image,
          axis: [0, 0],
        },
      };
      rows.push(row);
      addRow(row);
    });
    check();
  });
  make.addEventListener("click", () => {
    options.onMake(rows.map((row) => row.picture));
  });

  root.append(hint, input, list, status, make);
}
