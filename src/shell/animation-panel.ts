// The panel that makes an action (`[Begin Action N]`): the frames of the
// animation, each a sprite of the lifebar's sheet and how many ticks it lasts.
import type { FrameSpec } from "../editor/animation-structure.ts";
import { t } from "../i18n/i18n.ts";

export interface AnimationPanelOptions {
  /** The action number the key names, which the file does not have. */
  number: number;
  /** The sprites of the lifebar's sheet. */
  sprites: readonly { group: number; image: number }[];
  onMake(frames: FrameSpec[]): void;
}

const DEFAULT_TIME = 4;

export function renderAnimationPanel(
  root: HTMLElement,
  options: AnimationPanelOptions,
): void {
  root.replaceChildren();
  const frames: FrameSpec[] = [];
  const list = document.createElement("div");
  list.className = "animation-panel__frames";
  const make = document.createElement("wuik-button");
  make.setAttribute("variant", "primary");
  make.dataset.action = "make-action";
  make.textContent = t("animation.make", "Make action {{n}}", {
    n: String(options.number),
  });

  const hint = document.createElement("p");
  hint.className = "animation-panel__hint";
  hint.textContent = t(
    "animation.hint",
    "An action is a list of frames: each shows a sprite of the sheet for some ticks (60 a second); -1 holds the last frame for good.",
  );

  function show(): void {
    list.replaceChildren();
    frames.forEach((frame, index) => {
      const row = document.createElement("div");
      row.className = "animation-panel__frame";
      row.dataset.frame = String(index);
      const sprite = document.createElement("wuik-select");
      sprite.setAttribute("label", t("animation.sprite", "Sprite"));
      for (const choice of options.sprites) {
        sprite.appendChild(
          new Option(
            `${choice.group}, ${choice.image}`,
            `${choice.group},${choice.image}`,
          ),
        );
      }
      sprite.setAttribute("value", `${frame.group},${frame.image}`);
      sprite.dataset.action = "frame-sprite";
      sprite.addEventListener("wuik-change", (event) => {
        const [group, image] = String(
          (event as CustomEvent<{ value: string }>).detail.value,
        )
          .split(",")
          .map(Number);
        frame.group = group;
        frame.image = image;
      });
      const time = document.createElement("wuik-text-input");
      time.setAttribute("label", t("animation.ticks", "Ticks"));
      time.setAttribute("type", "number");
      time.setAttribute("value", String(frame.time));
      time.dataset.action = "frame-ticks";
      time.addEventListener("wuik-change", (event) => {
        const next = Number.parseInt(
          String((event as CustomEvent<{ value: string }>).detail.value),
          10,
        );
        if (Number.isInteger(next)) frame.time = next;
      });
      const remove = document.createElement("wuik-button");
      remove.setAttribute("variant", "secondary");
      remove.dataset.action = "remove-frame";
      remove.textContent = t("animation.remove", "Remove");
      remove.addEventListener("click", () => {
        frames.splice(index, 1);
        show();
      });
      row.append(sprite, time, remove);
      list.appendChild(row);
    });
    make.toggleAttribute("disabled", frames.length === 0);
  }

  const add = document.createElement("wuik-button");
  add.setAttribute("variant", "secondary");
  add.dataset.action = "add-frame";
  add.textContent = t("animation.addFrame", "Add a frame");
  add.addEventListener("click", () => {
    const first = options.sprites[0];
    if (first === undefined) return;
    const last = frames.at(-1);
    frames.push({
      group: last?.group ?? first.group,
      image: last?.image ?? first.image,
      time: last?.time ?? DEFAULT_TIME,
    });
    show();
  });
  make.addEventListener("click", () => {
    options.onMake(frames.map((frame) => ({ ...frame })));
  });

  root.append(hint, list, add, make);
  add.click();
}
