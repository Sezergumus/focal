// Updates a game's panel in place instead of rebuilding it. Nodes that did not change stay alive,
// so CSS transitions keep running and phones only repaint what a tap actually touched.

const template = document.createElement("template");

// Siblings match by id, then data-k, then their first class. Give a node a different data-k
// when it should be swapped for a fresh one (which replays its entrance animation).
function keyOf(el) {
  return (
    el.id ||
    el.getAttribute("data-k") ||
    (el.getAttribute("class") || "").trim().split(/\s+/)[0]
  );
}

function matches(a, b) {
  if (a.nodeType !== b.nodeType) return false;
  if (a.nodeType !== Node.ELEMENT_NODE) return true;
  return a.nodeName === b.nodeName && keyOf(a) === keyOf(b);
}

function morph(from, to) {
  // A game marks a node data-same when it already knows nothing inside it changed
  if (to.nodeType === Node.ELEMENT_NODE && to.hasAttribute("data-same")) return;
  if (from.isEqualNode(to)) return;
  if (from.nodeType !== Node.ELEMENT_NODE) {
    from.nodeValue = to.nodeValue;
    return;
  }

  for (const { name } of [...from.attributes]) {
    if (!to.hasAttribute(name)) from.removeAttribute(name);
  }
  for (const { name, value } of [...to.attributes]) {
    if (from.getAttribute(name) !== value) from.setAttribute(name, value);
  }

  let cur = from.firstChild;
  for (const next of [...to.childNodes]) {
    let hit = cur;
    if (next.nodeType === Node.ELEMENT_NODE) {
      while (hit && !matches(hit, next)) hit = hit.nextSibling;
    } else if (hit && !matches(hit, next)) {
      hit = null;
    }
    if (!hit) {
      from.insertBefore(next, cur);
      continue;
    }
    while (cur !== hit) {
      const stale = cur;
      cur = cur.nextSibling;
      stale.remove();
    }
    cur = hit.nextSibling;
    morph(hit, next);
  }
  while (cur) {
    const stale = cur;
    cur = cur.nextSibling;
    stale.remove();
  }
}

// True while the panel drawn last time is still on screen and can be updated in place
export const hasPanel = (game) =>
  !!game.panelEl && game.container.firstElementChild === game.panelEl;

// Returns the panel element when it was created from scratch (bind delegated listeners on it then),
// or null when the existing panel was updated in place.
export function patchPanel(game, html) {
  template.innerHTML = html;
  const next = template.content.firstElementChild;
  const { container } = game;
  if (hasPanel(game)) {
    morph(game.panelEl, next);
    return null;
  }
  container.replaceChildren(next);
  game.panelEl = next;
  return next;
}
