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

function numberField(
  label: string,
  value: number,
  action: string,
  onChange: (value: number) => void,
): HTMLElement {
  const wrap = document.createElement("label");
  wrap.className = "pictures-panel__field";
  const text = document.createElement("span");
  text.textContent = label;
  const input = document.createElement("input");
  input.type = "number";
  input.value = String(value);
  input.dataset.action = action;
  input.addEventListener("input", () => {
    const parsed = Number.parseInt(input.value, 10);
    if (Number.isInteger(parsed)) onChange(parsed);
  });
  wrap.append(text, input);
  return wrap;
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

  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/png";
  input.multiple = true;
  input.dataset.action = "picture-files";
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

  function marker(row: Row, mark: HTMLElement, image: HTMLImageElement): void {
    const scale =
      image.clientWidth > 0 ? image.clientWidth / row.picture.width : 1;
    mark.style.left = `${row.picture.axis[0] * scale}px`;
    mark.style.top = `${row.picture.axis[1] * scale}px`;
  }

  function addRow(row: Row): void {
    const item = document.createElement("section");
    item.className = "pictures-panel__row";
    item.dataset.picture = row.picture.name;
    const stage = document.createElement("div");
    stage.className = "pictures-panel__stage";
    const image = document.createElement("img");
    image.src = row.url;
    image.alt = row.picture.name;
    image.className = "pictures-panel__image";
    image.dataset.action = "pick-axis";
    const mark = document.createElement("span");
    mark.className = "pictures-panel__axis";
    stage.append(image, mark);
    const fields = document.createElement("div");
    fields.className = "pictures-panel__fields";
    const name = document.createElement("strong");
    name.textContent = `${row.picture.name} (${row.picture.width}×${row.picture.height})`;
    const axisX = numberField(
      t("pictures.axisX", "Axis x"),
      row.picture.axis[0],
      "axis-x",
      (value) => {
        row.picture.axis[0] = value;
        marker(row, mark, image);
      },
    );
    const axisY = numberField(
      t("pictures.axisY", "Axis y"),
      row.picture.axis[1],
      "axis-y",
      (value) => {
        row.picture.axis[1] = value;
        marker(row, mark, image);
      },
    );
    fields.append(
      name,
      numberField(
        t("pictures.group", "Group"),
        row.picture.group,
        "group",
        (value) => {
          row.picture.group = value;
          check();
        },
      ),
      numberField(
        t("pictures.image", "Image"),
        row.picture.image,
        "image",
        (value) => {
          row.picture.image = value;
          check();
        },
      ),
      axisX,
      axisY,
    );
    image.addEventListener("click", (event) => {
      const box = image.getBoundingClientRect();
      const scale = box.width > 0 ? box.width / row.picture.width : 1;
      const x = Math.round((event.clientX - box.left) / scale);
      const y = Math.round((event.clientY - box.top) / scale);
      row.picture.axis = [
        Math.min(Math.max(x, 0), row.picture.width),
        Math.min(Math.max(y, 0), row.picture.height),
      ];
      const [xInput, yInput] = [axisX, axisY].map(
        (field) => field.querySelector("input") as HTMLInputElement,
      );
      xInput.value = String(row.picture.axis[0]);
      yInput.value = String(row.picture.axis[1]);
      marker(row, mark, image);
    });
    image.addEventListener("load", () => marker(row, mark, image));
    item.append(stage, fields);
    list.appendChild(item);
  }

  input.addEventListener("change", async () => {
    const files = [...(input.files ?? [])];
    input.value = "";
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
