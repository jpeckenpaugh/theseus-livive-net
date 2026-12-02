// Theseus menu navigation.
//
// Keyboard and gamepad focus movement for menu screens. The module is
// deliberately generic: it works with plain buttons/links/inputs and with
// card-like elements marked `data-card`, `data-focusable`, or `data-menu-focus`.
//
// Integration notes for the shell:
// - Mark the active screen with `[data-menu-root]`, `[data-screen]`, or
//   `.screen`. If none exist, the whole document is used.
// - Elements inside `[data-no-nav]` are ignored.
// - `installMenuNav({ root })` may be used to pin a specific container.

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "area[href]",
  "button",
  "input:not([type='hidden'])",
  "select",
  "textarea",
  "summary",
  "[contenteditable='true']",
  "[tabindex]",
  "[role='button']",
  "[role='link']",
  "[role='menuitem']",
  "[role='menuitemradio']",
  "[data-menu-focus]",
  "[data-card]",
  "[data-focusable]",
].join(",");

const SCOPE_SELECTOR = "[data-menu-root], [data-screen], .screen";
const NO_NAV_SELECTOR = "[data-no-nav]";
const MENU_ATTR = "data-menu-focus";

const STICK_DEADZONE = 0.5;
const PAD_REPEAT_MS = 180;

let trackedFocus = null;

function isElement(value) {
  return Boolean(value) && value.nodeType === 1;
}

function isNativelyFocusable(el) {
  if (!isElement(el)) return false;
  if (el.matches("button, a[href], input, select, textarea, summary, [contenteditable='true']")) {
    return true;
  }
  return el.tabIndex >= 0;
}

function isTextLike(el) {
  if (!isElement(el)) return false;
  if (el.isContentEditable) return true;

  const tag = el.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;

  if (tag === "INPUT") {
    const type = (el.getAttribute("type") || "text").toLowerCase();
    return ![
      "button",
      "submit",
      "reset",
      "checkbox",
      "radio",
      "range",
      "image",
      "file",
      "color",
    ].includes(type);
  }

  return false;
}

function blocksArrowKeys(el) {
  if (!isElement(el)) return false;
  if (isTextLike(el)) return true;
  if (el.tagName === "INPUT") {
    return (el.getAttribute("type") || "text").toLowerCase() === "range";
  }
  return false;
}

function isShown(el) {
  if (!isElement(el) || !el.isConnected) return false;
  if (el.hidden) return false;
  if (!el.getClientRects().length) return false;

  const style = getComputedStyle(el);
  if (style.display === "none") return false;
  if (style.visibility === "hidden" || style.visibility === "collapse") return false;

  return true;
}

function hiddenByAncestor(el) {
  let node = el;

  while (node && node !== document.body && node !== document.documentElement) {
    if (node.hidden) return true;
    if (node.getAttribute && node.getAttribute("aria-hidden") === "true") return true;
    if (node.hasAttribute && node.hasAttribute("inert")) return true;

    const style = getComputedStyle(node);
    if (style.display === "none") return true;
    if (style.visibility === "hidden" || style.visibility === "collapse") return true;
    if (Number(style.opacity) === 0) return true;

    node = node.parentElement;
  }

  return false;
}

function isNavigable(el) {
  if (!isElement(el)) return false;
  if (!el.isConnected) return false;
  if (el.closest(NO_NAV_SELECTOR)) return false;
  if (el.closest("[inert]")) return false;

  if (el.disabled) return false;
  if (el.getAttribute("aria-disabled") === "true") return false;
  if (el.hasAttribute("data-disabled")) return false;
  if (el.matches(":disabled")) return false;

  if (el.tagName === "INPUT" && (el.getAttribute("type") || "").toLowerCase() === "hidden") {
    return false;
  }

  if (hiddenByAncestor(el)) return false;
  if (!isShown(el)) return false;

  return true;
}

function ensureFocusable(el) {
  if (!isElement(el)) return false;
  if (isNativelyFocusable(el)) return true;

  try {
    el.setAttribute("tabindex", "-1");
    return true;
  } catch {
    return false;
  }
}

function focusElement(el) {
  if (!isElement(el) || typeof el.focus !== "function") return null;
  if (!ensureFocusable(el)) return null;

  try {
    el.focus({ preventScroll: true });
  } catch {
    try {
      el.focus();
    } catch {
      return null;
    }
  }

  if (document.activeElement !== el) {
    try {
      el.focus();
    } catch {
      return null;
    }
  }

  if (trackedFocus && trackedFocus !== el) {
    trackedFocus.removeAttribute(MENU_ATTR);
  }

  try {
    el.setAttribute(MENU_ATTR, "");
  } catch {
    // Non-element or frozen node; focus still works.
  }
  trackedFocus = el;

  try {
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
  } catch {
    // Older engines: focus() already scrolled.
  }

  return el;
}

function collectFocusables(root) {
  const scope = root && typeof root.querySelectorAll === "function" ? root : document;
  const nodes = [...scope.querySelectorAll(FOCUSABLE_SELECTOR)];
  const seen = new Set();
  const items = [];

  for (const el of nodes) {
    if (seen.has(el)) continue;
    seen.add(el);
    if (isNavigable(el)) items.push(el);
  }

  return items;
}

function resolveScope(explicitRoot) {
  if (explicitRoot) {
    return typeof explicitRoot === "function" ? explicitRoot() : explicitRoot;
  }

  const focused = document.activeElement;
  if (focused && focused !== document.body) {
    const container = focused.closest(SCOPE_SELECTOR);
    if (container && isShown(container)) return container;
  }

  const candidates = [...document.querySelectorAll(SCOPE_SELECTOR)].filter(isShown);
  if (candidates.length === 0) return document;

  for (let i = candidates.length - 1; i >= 0; i -= 1) {
    const el = candidates[i];
    if (
      el.matches(
        ".active, [data-active], [data-screen-active], [aria-current='page'], [aria-expanded='true']",
      )
    ) {
      return el;
    }
  }

  return candidates[candidates.length - 1];
}

function moveFocus(direction, root) {
  const items = collectFocusables(root);
  if (items.length === 0) {
    focusFirst(root);
    return;
  }

  const current = document.activeElement;
  const index = items.indexOf(current);

  let next;
  if (index === -1) {
    next = direction > 0 ? items[0] : items[items.length - 1];
  } else {
    next = items[(index + direction + items.length) % items.length];
  }

  focusElement(next);
}

function activateFocused(root) {
  const el = document.activeElement;

  const inside = root
    ? root === document || (typeof root.contains === "function" && root.contains(el))
    : true;

  if (!isElement(el) || el === document.body || !inside || !isNavigable(el)) {
    focusFirst(root);
    return;
  }

  try {
    el.click();
  } catch {
    // Some custom elements may throw on click(); navigation still works.
  }
}

export function focusFirst(root) {
  const items = collectFocusables(root);
  if (items.length === 0) return null;
  return focusElement(items[0]);
}

export function installMenuNav({ onBack, isActive, root } = {}) {
  const controller = new AbortController();
  const { signal } = controller;

  let rafId = 0;
  let prevA = false;
  let prevB = false;
  let stickDirection = 0;
  let lastStickMove = 0;

  const navActive = () => (typeof isActive === "function" ? Boolean(isActive()) : true);
  const scope = () => resolveScope(root);

  function back() {
    if (typeof onBack === "function") onBack();
  }

  function onKeyDown(event) {
    if (!navActive()) return;
    if (event.defaultPrevented) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;

    const target = event.target;
    if (isElement(target) && target.closest(NO_NAV_SELECTOR)) return;

    const key = event.key;
    const direction = key === "ArrowDown" || key === "ArrowRight"
      ? 1
      : key === "ArrowUp" || key === "ArrowLeft"
        ? -1
        : 0;

    if (direction !== 0) {
      // Let range sliders, selects, and text fields keep their native keys.
      if (blocksArrowKeys(target)) return;
      event.preventDefault();
      moveFocus(direction, scope());
      return;
    }

    if (key === "Escape" || key === "Backspace") {
      // Backspace inside a field edits text; Escape still backs out.
      if (key === "Backspace" && isTextLike(target)) return;
      event.preventDefault();
      back();
      return;
    }

    if (key === "Enter" || key === " " || key === "Spacebar" || key === "Space") {
      if (event.repeat) return;
      if (isTextLike(target)) return;
      if (isElement(target) && target.matches("input[type='range']")) return;

      const el = document.activeElement;

      if (!isElement(el) || el === document.body || !isNavigable(el)) {
        event.preventDefault();
        focusFirst(scope());
        return;
      }

      event.preventDefault();
      try {
        el.click();
      } catch {
        // Ignore custom-element click errors.
      }
    }
  }

  function onFocusIn(event) {
    if (!navActive()) return;
    const el = event.target;
    if (!isElement(el)) return;

    if (trackedFocus && trackedFocus !== el) {
      trackedFocus.removeAttribute(MENU_ATTR);
    }

    if (!el.closest(NO_NAV_SELECTOR) && isNavigable(el)) {
      try {
        el.setAttribute(MENU_ATTR, "");
      } catch {
        // Ignore frozen nodes.
      }
      trackedFocus = el;
    }
  }

  function onFocusOut(event) {
    if (event.target === trackedFocus) {
      try {
        event.target.removeAttribute(MENU_ATTR);
      } catch {
        // Ignore frozen nodes.
      }
      trackedFocus = null;
    }
  }

  function firstConnectedPad() {
    if (typeof navigator === "undefined" || typeof navigator.getGamepads !== "function") {
      return null;
    }

    let pads;
    try {
      pads = navigator.getGamepads();
    } catch {
      return null;
    }
    if (!pads) return null;

    for (const pad of pads) {
      if (pad && pad.connected) return pad;
    }
    return null;
  }

  function pollGamepad() {
    rafId = requestAnimationFrame(pollGamepad);

    if (!navActive()) {
      prevA = false;
      prevB = false;
      stickDirection = 0;
      return;
    }

    const pad = firstConnectedPad();
    if (!pad) {
      prevA = false;
      prevB = false;
      stickDirection = 0;
      return;
    }

    const buttons = pad.buttons || [];
    const pressed = (index) => Boolean(buttons[index] && buttons[index].pressed);

    const a = pressed(0);
    const b = pressed(1);

    if (a && !prevA) activateFocused(scope());
    if (b && !prevB) back();

    prevA = a;
    prevB = b;

    const axes = pad.axes || [];
    const ax = Number(axes[0]) || 0;
    const ay = Number(axes[1]) || 0;

    let direction = 0;
    if (pressed(12) || pressed(14) || ay < -STICK_DEADZONE || ax < -STICK_DEADZONE) {
      direction = -1;
    }
    if (pressed(13) || pressed(15) || ay > STICK_DEADZONE || ax > STICK_DEADZONE) {
      direction = 1;
    }
    // Explicit D-pad left/right wins over a diagonal stick.
    if (pressed(14)) direction = -1;
    if (pressed(15)) direction = 1;

    if (direction !== 0) {
      const now = performance.now();
      if (direction !== stickDirection) {
        moveFocus(direction, scope());
        stickDirection = direction;
        lastStickMove = now;
      } else if (now - lastStickMove >= PAD_REPEAT_MS) {
        moveFocus(direction, scope());
        lastStickMove = now;
      }
    } else {
      stickDirection = 0;
    }
  }

  document.addEventListener("keydown", onKeyDown, { signal });
  document.addEventListener("focusin", onFocusIn, { signal });
  document.addEventListener("focusout", onFocusOut, { signal });
  rafId = requestAnimationFrame(pollGamepad);

  return function dispose() {
    controller.abort();

    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }

    if (trackedFocus) {
      try {
        trackedFocus.removeAttribute(MENU_ATTR);
      } catch {
        // Ignore.
      }
      trackedFocus = null;
    }
  };
}
