// Copied from lifebar-viewer-web v0.14.0 (src/preview/state-controls.ts), see .vibe/decisions/015.
// The states to try beside the preview, grouped by what they show. Every
// control writes its value into the shared `MatchControls` and tells the
// preview at once; the widgets are built once and brought back in line with
// the controls after each change (a Hit moves its side's slider), so focus
// stays where the user left it.
import { t } from "../i18n/i18n.ts";
import {
  type CallName,
  type LifebarFeatures,
  MAX_TEAM_SIZE,
  MESSAGE_KINDS,
  type MatchControls,
  type MessageId,
  POWER_LEVEL,
  POWER_MAX,
  type TeamMode,
  WIN_KINDS,
  hitSide,
  newComboHit,
  sendMessage,
} from "./match-state.ts";

export interface StateControlsOptions {
  controls: MatchControls;
  features: LifebarFeatures;
  /** The preview's clock, so a call starts playing from its first tick. */
  currentTick(): number;
  /** Told before a call starts, to have what it shows ready. */
  prepareCall(name: CallName): void;
  /** Told before a message is sent, to have its sprite ready. */
  prepareMessage(side: 0 | 1, id: MessageId): void;
  /** A control changed the state: draw it now. */
  onChange(): void;
}

const SIDES = [0, 1] as const;
const CALL_NAMES: CallName[] = [
  "round",
  "single",
  "final",
  "fight",
  "ko",
  "dko",
  "timeover",
  "win",
  "draw",
];
const GAME_MODES = [
  "versus",
  "arcade",
  "training",
  "survival",
  "timeattack",
  "watch",
];
const TEAM_MODES: TeamMode[] = ["single", "simul", "turns", "tag"];
const POWER_LEVELS = [0, 1, 2, 3];
const MAX_ROUNDS_WON = 3;
const MAX_ROUND = 9;

function sideName(side: number): string {
  return t("controls.player", "Player {{n}}", { n: String(side + 1) });
}

function callLabel(name: CallName): string {
  switch (name) {
    case "round":
      return t("controls.call.round", "Round");
    case "single":
      return t("controls.call.single", "Single round");
    case "final":
      return t("controls.call.final", "Final round");
    case "fight":
      return t("controls.call.fight", "Fight");
    case "ko":
      return t("controls.call.ko", "K.O.");
    case "dko":
      return t("controls.call.dko", "Double K.O.");
    case "timeover":
      return t("controls.call.timeover", "Time over");
    case "win":
      return t("controls.call.win", "Win");
    case "draw":
      return t("controls.call.draw", "Draw");
  }
}

function messageLabel(id: MessageId): string {
  switch (id) {
    case "firstAttack":
      return t("controls.message.firstAttack", "First attack");
    case "counterHit":
      return t("controls.message.counterHit", "Counter hit");
    case "technical":
      return t("controls.message.technical", "Technical");
    case "reversal":
      return t("controls.message.reversal", "Reversal");
    case "parry":
      return t("controls.message.parry", "Parry");
    case "justDefend":
      return t("controls.message.justDefend", "Just defend");
    case "danger":
      return t("controls.message.danger", "Danger");
    case "dizzy":
      return t("controls.message.dizzy", "Dizzy");
    case "guardBreak":
      return t("controls.message.guardBreak", "Guard break");
    case "partnerDown":
      return t("controls.message.partnerDown", "Partner down");
    case "combo3":
      return t("controls.message.combo3", "Combo of 3 hits");
    case "combo5":
      return t("controls.message.combo5", "Combo of 5 hits");
    case "combo10":
      return t("controls.message.combo10", "Combo of 10 hits");
    case "combo15":
      return t("controls.message.combo15", "Combo of 15 hits");
    case "combo20":
      return t("controls.message.combo20", "Combo of 20 hits");
    case "combo25":
      return t("controls.message.combo25", "Combo of 25 hits");
    case "winClutch":
      return t("controls.message.winClutch", "Win by a clutch");
    case "winPerfect":
      return t("controls.message.winPerfect", "Win, perfect");
    case "winHyper":
      return t("controls.message.winHyper", "Win with a hyper");
    case "winSpecial":
      return t("controls.message.winSpecial", "Win with a special");
  }
}

function winKindLabel(kind: (typeof WIN_KINDS)[number]): string {
  switch (kind) {
    case "normal":
      return t("controls.winKind.normal", "Normal");
    case "special":
      return t("controls.winKind.special", "Special");
    case "hyper":
      return t("controls.winKind.hyper", "Hyper");
    case "cheese":
      return t("controls.winKind.cheese", "Cheese");
    case "time":
      return t("controls.winKind.time", "Time over");
    case "throw":
      return t("controls.winKind.throw", "Throw");
    case "suicide":
      return t("controls.winKind.suicide", "Suicide");
  }
}

function modeLabel(mode: TeamMode): string {
  switch (mode) {
    case "single":
      return t("controls.mode.single", "One against one");
    case "simul":
      return t("controls.mode.simul", "Simul");
    case "turns":
      return t("controls.mode.turns", "Turns");
    case "tag":
      return t("controls.mode.tag", "Tag");
  }
}

/** Widgets are kept with the function that brings them back in line with the controls. */
type Sync = () => void;

/** The groups the states are folded into: the most used are open at first. */
const OPEN_GROUPS = new Set(["life", "power", "combo", "messages", "calls"]);

/**
 * A group of controls under a heading of the kit's (a row that opens and folds
 * it). Returns the body the controls go in: folding hides it and keeps every
 * control, so a value is what it was when the group opens again.
 */
function group(root: HTMLElement, id: string, heading: string): HTMLElement {
  const section = document.createElement("section");
  section.className = "state-controls__group";
  section.setAttribute("role", "group");
  section.setAttribute("aria-label", heading);
  const title = document.createElement("wuik-list-row");
  title.className = "state-controls__heading";
  title.dataset.group = id;
  title.dataset.typeahead = heading;
  title.setAttribute("expandable", "");
  title.setAttribute("heading-level", "4");
  title.textContent = heading;
  const body = document.createElement("div");
  body.className = "state-controls__body";
  const open = OPEN_GROUPS.has(id);
  title.toggleAttribute("expanded", open);
  body.hidden = !open;
  title.addEventListener("wuik-toggle", (event) => {
    body.hidden = !(event as CustomEvent<{ expanded: boolean }>).detail
      .expanded;
  });
  section.append(title, body);
  root.appendChild(section);
  return body;
}

function row(parent: HTMLElement): HTMLElement {
  const element = document.createElement("div");
  element.className = "state-controls__row";
  parent.appendChild(element);
  return element;
}

/** The short name of a side that heads a control, so P1 and P2 can be told apart. */
function caption(parent: HTMLElement, text: string): void {
  const element = document.createElement("span");
  element.className = "state-controls__caption";
  element.textContent = text;
  parent.appendChild(element);
}

/** A row headed by the short name of its side. */
function sideRow(parent: HTMLElement, side: number): HTMLElement {
  const line = row(parent);
  caption(line, t("controls.sideShort", "P{{n}}", { n: String(side + 1) }));
  return line;
}

function setAttribute(element: HTMLElement, name: string, value: string): void {
  if (element.getAttribute(name) !== value) element.setAttribute(name, value);
}

export function renderStateControls(
  root: HTMLElement,
  options: StateControlsOptions,
): void {
  root.replaceChildren();
  const { controls, features } = options;
  const syncs: Sync[] = [];

  function changed(): void {
    for (const sync of syncs) sync();
    options.onChange();
  }

  function slider(
    parent: HTMLElement,
    name: string,
    label: string,
    range: { min: number; max: number; step?: number },
    read: () => number,
    write: (value: number) => void,
    showLabel = false,
  ): HTMLElement {
    const element = document.createElement("wuik-slider");
    element.dataset.control = name;
    element.setAttribute("label", label);
    // The kit draws the name over the control; elsewhere the row's caption says it.
    element.toggleAttribute("show-label", showLabel);
    element.setAttribute("min", String(range.min));
    element.setAttribute("max", String(range.max));
    element.setAttribute("step", String(range.step ?? 1));
    element.setAttribute("value", String(read()));
    element.addEventListener("wuik-input", (event) => {
      write(Number((event as CustomEvent<{ value: number }>).detail.value));
      changed();
    });
    syncs.push(() => setAttribute(element, "value", String(read())));
    parent.appendChild(element);
    return element;
  }

  function select(
    parent: HTMLElement,
    name: string,
    label: string,
    options_: { value: string; text: string }[],
    read: () => string,
    write: (value: string) => void,
    labelShown = true,
  ): HTMLElement {
    const element = document.createElement("wuik-select");
    element.dataset.control = name;
    // A select in a row headed by its side keeps its name for assistive technology only.
    element.setAttribute(labelShown ? "label" : "aria-label", label);
    for (const option of options_) {
      const child = document.createElement("option");
      child.value = option.value;
      child.textContent = option.text;
      element.appendChild(child);
    }
    element.setAttribute("value", read());
    element.addEventListener("wuik-change", (event) => {
      write((event as CustomEvent<{ value: string }>).detail.value);
      changed();
    });
    syncs.push(() => setAttribute(element, "value", read()));
    parent.appendChild(element);
    return element;
  }

  function button(
    parent: HTMLElement,
    name: string,
    text: string,
    onClick: () => void,
    variant = "secondary",
  ): HTMLElement {
    const element = document.createElement("wuik-button");
    element.dataset.control = name;
    element.setAttribute("variant", variant);
    element.textContent = text;
    element.addEventListener("click", () => {
      onClick();
      changed();
    });
    parent.appendChild(element);
    return element;
  }

  function toggle(
    parent: HTMLElement,
    name: string,
    label: string,
    read: () => boolean,
    write: (value: boolean) => void,
  ): HTMLElement {
    const element = document.createElement("wuik-switch");
    element.dataset.control = name;
    element.setAttribute("label", label);
    if (read()) element.setAttribute("checked", "");
    element.addEventListener("wuik-change", (event) => {
      write(
        Boolean((event as CustomEvent<{ checked: boolean }>).detail.checked),
      );
      changed();
    });
    parent.appendChild(element);
    return element;
  }

  // --- Life: each side's bar, and the Hit that makes it trail ----------------
  const life = group(root, "life", t("controls.life", "Life"));
  for (const side of SIDES) {
    const line = sideRow(life, side);
    slider(
      line,
      `life-${side}`,
      sideName(side),
      { min: 0, max: 100 },
      () => controls.sides[side].life,
      (value) => {
        controls.sides[side].life = value;
      },
    );
    button(line, `hit-${side}`, t("controls.hit", "Hit"), () =>
      hitSide(controls, side, options.currentTick()),
    );
  }

  // --- Power and its levels ---------------------------------------------------
  const power = group(root, "power", t("controls.power", "Power"));
  for (const side of SIDES) {
    slider(
      sideRow(power, side),
      `power-${side}`,
      sideName(side),
      { min: 0, max: POWER_MAX, step: 10 },
      () => controls.sides[side].power,
      (value) => {
        controls.sides[side].power = value;
      },
    );
    const levels = row(power);
    caption(levels, t("controls.level", "Level"));
    for (const level of POWER_LEVELS) {
      const levelButton = button(
        levels,
        `power-level-${side}-${level}`,
        String(level),
        () => {
          controls.sides[side].power = level * POWER_LEVEL;
        },
      );
      levelButton.setAttribute(
        "aria-label",
        t("controls.levelOf", "Power level {{n}}, {{player}}", {
          n: String(level),
          player: sideName(side),
        }),
      );
    }
  }

  // --- Combo ------------------------------------------------------------------
  const combo = group(root, "combo", t("controls.combo", "Combo hits"));
  for (const side of SIDES) {
    slider(
      sideRow(combo, side),
      `combo-${side}`,
      sideName(side),
      { min: 0, max: 99 },
      () => controls.sides[side].comboHits,
      (value) => {
        controls.sides[side].comboHits = value;
        controls.sides[side].comboChangedTick = options.currentTick();
      },
    );
  }
  for (const side of SIDES) {
    const line = row(combo);
    slider(
      line,
      `combo-damage-${side}`,
      t("controls.comboDamageOf", "Damage, {{player}}", {
        player: sideName(side),
      }),
      { min: 0, max: 999 },
      () => controls.sides[side].comboDamage,
      (value) => {
        controls.sides[side].comboDamage = value;
      },
      true,
    );
    button(
      line,
      `combo-hit-${side}`,
      t("controls.comboNewHit", "New hit"),
      () => newComboHit(controls, side, options.currentTick()),
    );
  }

  // --- [Action] messages, sent for a side and slid in and out as in a match ---------
  const messages = group(root, "messages", t("controls.messages", "Messages"));
  let chosen: MessageId = MESSAGE_KINDS[0].id;
  const kind = select(
    messages,
    "message",
    t("controls.messageKind", "Message"),
    MESSAGE_KINDS.map((entry) => ({
      value: entry.id,
      text: messageLabel(entry.id),
    })),
    () => chosen,
    (value) => {
      chosen = value as MessageId;
    },
  );
  const messageButtons = row(messages);
  messageButtons.classList.add("state-controls__row--wrap");
  const sendButtons = SIDES.map((side) =>
    button(
      messageButtons,
      `message-send-${side}`,
      t("controls.messageSend", "Send for {{player}}", {
        player: sideName(side),
      }),
      () => {
        options.prepareMessage(side, chosen);
        sendMessage(controls, side, chosen, options.currentTick());
      },
    ),
  );
  const clearButton = button(
    messageButtons,
    "message-clear",
    t("controls.messageClear", "Clear"),
    () => {
      controls.messages = [[], []];
    },
    "ghost",
  );
  const hold = toggle(
    messages,
    "message-hold",
    t("controls.messageHold", "Keep messages on screen, to place them"),
    () => controls.holdMessages,
    (value) => {
      controls.holdMessages = value;
    },
  );
  syncs.push(() => hold.toggleAttribute("checked", controls.holdMessages));
  if (!features.action) {
    const note = document.createElement("p");
    note.className = "state-controls__note";
    note.textContent = t(
      "controls.messageNone",
      "This lifebar has no [Action] section: Ikemen GO shows no message with it.",
    );
    messages.appendChild(note);
    for (const element of [kind, clearButton, hold, ...sendButtons]) {
      element.setAttribute("disabled", "");
    }
  }

  // --- Calls, played from their start -----------------------------------------
  const calls = group(root, "calls", t("controls.calls", "Calls"));
  const callButtons = row(calls);
  callButtons.classList.add("state-controls__row--wrap");
  for (const name of CALL_NAMES) {
    button(callButtons, `call-${name}`, callLabel(name), () => {
      // The library picks the single round's call from the state: the first
      // round of a match each side wins with one round.
      if (name === "single") {
        controls.round = 1;
        controls.winsNeeded = 1;
      } else if (name === "final") {
        // A round after the first that both sides decide.
        controls.round = 2;
        controls.winsNeeded = 2;
        for (const side of controls.sides) side.roundsWon = 1;
      } else if (name === "round" && controls.winsNeeded === 1) {
        controls.winsNeeded = 2;
      }
      options.prepareCall(name);
      controls.call = { name, startTick: options.currentTick() };
    });
  }
  button(
    callButtons,
    "call-clear",
    t("controls.callClear", "Clear"),
    () => {
      controls.call = null;
    },
    "ghost",
  );
  select(
    calls,
    "winner",
    t("controls.winner", "Winner of the Win call"),
    SIDES.map((side) => ({ value: String(side), text: sideName(side) })),
    () => String(controls.winner),
    (value) => {
      controls.winner = Number(value) === 1 ? 1 : 0;
    },
  );

  // --- Guard, stun and red life: only when the file has them -------------------
  const gauges: {
    name: string;
    heading: string;
    key: "guard" | "stun" | "redLife";
    present: boolean;
  }[] = [
    {
      name: "guard",
      heading: t("controls.guard", "Guard"),
      key: "guard",
      present: features.guard,
    },
    {
      name: "stun",
      heading: t("controls.stun", "Stun"),
      key: "stun",
      present: features.stun,
    },
    {
      name: "red-life",
      heading: t("controls.redLife", "Red life"),
      key: "redLife",
      present: features.redLife,
    },
  ];
  for (const gauge of gauges) {
    if (!gauge.present) continue;
    const section = group(root, gauge.name, gauge.heading);
    for (const side of SIDES) {
      slider(
        sideRow(section, side),
        `${gauge.name}-${side}`,
        sideName(side),
        { min: 0, max: 100 },
        () => controls.sides[side][gauge.key],
        (value) => {
          controls.sides[side][gauge.key] = value;
        },
      );
    }
  }

  // --- Timer and round --------------------------------------------------------
  const timer = group(root, "timer", t("controls.timer", "Timer and round"));
  const secondsRow = row(timer);
  const seconds = slider(
    secondsRow,
    "seconds",
    t("controls.seconds", "Seconds left"),
    { min: 0, max: 99 },
    () => controls.seconds,
    (value) => {
      controls.seconds = value;
    },
    true,
  );
  const noLimit = toggle(
    timer,
    "no-time-limit",
    t("controls.noTimeLimit", "No time limit"),
    () => controls.noTimeLimit,
    (value) => {
      controls.noTimeLimit = value;
    },
  );
  syncs.push(() => {
    seconds.toggleAttribute("disabled", controls.noTimeLimit);
    noLimit.toggleAttribute("checked", controls.noTimeLimit);
  });
  select(
    timer,
    "round",
    t("controls.round", "Round"),
    Array.from({ length: MAX_ROUND }, (_, i) => ({
      value: String(i + 1),
      text: String(i + 1),
    })),
    () => String(controls.round),
    (value) => {
      controls.round = Number(value);
    },
  );

  // --- Rounds won -------------------------------------------------------------
  const wins = group(root, "wins", t("controls.wins", "Rounds won"));
  // The mode sections of the lifebar ([WinCount]...) show in the game modes they list.
  select(
    wins,
    "game-mode",
    t("controls.gameMode", "Game mode"),
    [
      { value: "", text: t("controls.gameModes.none", "None") },
      ...GAME_MODES.map((mode) => ({
        value: mode,
        text: t(`controls.gameModes.${mode}`, mode),
      })),
    ],
    () => controls.gameMode,
    (value) => {
      controls.gameMode = value;
    },
  );
  slider(
    wins,
    "elapsed-seconds",
    t("controls.elapsedSeconds", "Time so far, seconds"),
    { min: 0, max: 3600 },
    () => controls.elapsedSeconds,
    (value) => {
      controls.elapsedSeconds = value;
    },
    true,
  );
  select(
    wins,
    "match-no",
    t("controls.matchNo", "Match number"),
    Array.from({ length: 9 }, (_, i) => ({
      value: String(i + 1),
      text: String(i + 1),
    })),
    () => String(controls.matchNo),
    (value) => {
      controls.matchNo = Number(value);
    },
  );
  for (const side of SIDES) {
    slider(
      wins,
      `score-${side}`,
      t("controls.scoreOf", "Score, {{player}}", { player: sideName(side) }),
      { min: 0, max: 999999, step: 100 },
      () => controls.scores[side],
      (value) => {
        controls.scores[side] = value;
      },
      true,
    );
    select(
      wins,
      `ai-level-${side}`,
      t("controls.aiLevelOf", "AI level, {{player}}", {
        player: sideName(side),
      }),
      Array.from({ length: 9 }, (_, i) => ({
        value: String(i),
        text: String(i),
      })),
      () => String(controls.aiLevels[side]),
      (value) => {
        controls.aiLevels[side] = Number(value);
      },
    );
  }
  for (const side of SIDES) {
    select(
      wins,
      `win-count-${side}`,
      t("controls.winCountOf", "Wins in a row, {{player}}", {
        player: sideName(side),
      }),
      Array.from({ length: 10 }, (_, i) => ({
        value: String(i),
        text: String(i),
      })),
      () => String(controls.winCounts[side]),
      (value) => {
        controls.winCounts[side] = Number(value);
      },
    );
  }
  for (const side of SIDES) {
    const line = sideRow(wins, side);
    const count = select(
      line,
      `wins-${side}`,
      t("controls.winsOf", "Rounds won, {{player}}", {
        player: sideName(side),
      }),
      Array.from({ length: MAX_ROUNDS_WON + 1 }, (_, i) => ({
        value: String(i),
        text: String(i),
      })),
      () => String(controls.sides[side].roundsWon),
      (value) => {
        controls.sides[side].roundsWon = Number(value);
      },
      false,
    );
    count.classList.add("state-controls__count");
    select(
      line,
      `win-kind-${side}`,
      t("controls.winKindOf", "How the rounds were won, {{player}}", {
        player: sideName(side),
      }),
      WIN_KINDS.map((kind) => ({ value: kind, text: winKindLabel(kind) })),
      () => controls.sides[side].winKind,
      (value) => {
        controls.sides[side].winKind = value as (typeof WIN_KINDS)[number];
      },
      false,
    );
    toggle(
      row(wins),
      `perfect-${side}`,
      t("controls.perfectOf", "Perfect, {{player}}", {
        player: sideName(side),
      }),
      () => controls.sides[side].perfect,
      (value) => {
        controls.sides[side].perfect = value;
      },
    );
  }

  // --- Team: the mode, its size and the fighters' names -----------------------
  const team = group(root, "team", t("controls.team", "Team and names"));
  select(
    team,
    "mode",
    t("controls.modeLabel", "Team mode"),
    TEAM_MODES.map((mode) => ({ value: mode, text: modeLabel(mode) })),
    () => controls.mode,
    (value) => {
      controls.mode = value as TeamMode;
    },
  );
  const size = select(
    team,
    "size",
    t("controls.size", "Fighters per side"),
    [2, 3, 4].map((n) => ({ value: String(n), text: String(n) })),
    () => String(Math.max(2, controls.size)),
    (value) => {
      controls.size = Number(value);
    },
  );
  syncs.push(() => size.toggleAttribute("hidden", controls.mode === "single"));
  size.toggleAttribute("hidden", controls.mode === "single");

  for (const side of SIDES) {
    for (let member = 0; member < MAX_TEAM_SIZE; member++) {
      const field = document.createElement("wuik-text-input");
      field.dataset.control = `name-${side}-${member}`;
      field.setAttribute(
        "label",
        t("controls.name", "{{player}}, fighter {{n}}", {
          player: sideName(side),
          n: String(member + 1),
        }),
      );
      field.setAttribute("value", controls.sides[side].names[member] ?? "");
      field.addEventListener("wuik-input", (event) => {
        controls.sides[side].names[member] = String(
          (event as CustomEvent<{ value: string }>).detail.value,
        );
        options.onChange();
      });
      const visible = (): boolean =>
        member < (controls.mode === "single" ? 1 : controls.size);
      syncs.push(() => field.toggleAttribute("hidden", !visible()));
      field.toggleAttribute("hidden", !visible());
      team.appendChild(field);
    }
  }

  for (const sync of syncs) sync();
}
