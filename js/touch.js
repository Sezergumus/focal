// Input capabilities shared by every game.

const query = (q) => typeof window !== "undefined" && !!window.matchMedia?.(q).matches;

export const isTouch = query("(pointer: coarse)");
export const reducedMotion = () => query("(prefers-reduced-motion: reduce)");

// Hover styles only apply under .can-hover, so they never stick after a tap on a phone.
if (query("(hover: hover) and (pointer: fine)")) {
  document.documentElement.classList.add("can-hover");
}

// Short tick on phones that support it (Android). iOS Safari has no web vibration.
export function haptic(ms = 8) {
  if (!isTouch || !navigator.vibrate) return;
  try {
    navigator.vibrate(ms);
  } catch {
    // vibration is a nicety, never an error
  }
}
