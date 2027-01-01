// Interface pieces every game shares: a one-line status above the board and a row of round
// controls under it, always in the same place and the same order.

import { ico } from "./icons.js";

export const statusLine = (text, side = "") =>
  `<div class="status-line"><span class="status-text">${text}</span><span class="status-side">${side}</span></div>`;

// Small lamps for "n of total"
export const dots = (n, total) =>
  Array.from({ length: total }, (_, i) => `<i class="status-dot-mark ${i < n ? "on" : ""}"></i>`).join("");

// The rules in one or two sentences. Phones show them on the first visit and behind "rules and sound" in the game menu.
export const tip = (html) => `<div class="game-tip">${html}</div>`;

export const controls = (...buttons) => `<div class="game-controls">${buttons.join("")}</div>`;

// kind: "" | "is-main" (large, filled) | "is-gold" (outlined)
export function control({ id, icon, label, kind = "", disabled = false, title = "", style = "", extra = "" }) {
  return `<button type="button" id="${id}" class="ctl ${kind}" ${title ? `title="${title}"` : ""} ${style ? `style="${style}"` : ""} ${disabled ? "disabled" : ""}><span class="ctl-face">${ico(icon)}${extra}</span><span class="ctl-label">${label}</span></button>`;
}

export const undoControl = (id, game) =>
  control({ id, icon: "undo", label: "undo", disabled: game.history.length === 0 || game.solved });

export const resetControl = (id, game) =>
  control({ id, icon: "reset", label: "restart", disabled: game.solved, title: "Return to the starting position" });

// The wipe drains while the next hint is cooling down
export const hintControl = (id, game, cooling, seconds = 3) =>
  control({
    id,
    icon: "lantern",
    label: "hint",
    kind: `is-gold ${cooling ? "cooldown-active" : ""}`,
    disabled: game.solved,
    style: `--cooldown-dur: ${seconds}s`,
    extra: '<span class="ctl-wipe"></span>',
  });

// For games that update their panel by hand
export function syncControls(root, prefix, game) {
  const set = (name, off) => {
    const btn = root.querySelector(`#${prefix}-${name}-btn`);
    if (btn) btn.disabled = off;
  };
  set("undo", game.history.length === 0 || game.solved);
  set("reset", game.solved);
  if (game.solved) set("hint", true);
}
