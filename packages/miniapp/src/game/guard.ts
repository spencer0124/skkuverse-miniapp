const INPUT_EVENTS = [
  'keydown',
  'keyup',
  'keypress',
  'beforeinput',
  'input',
  'change',
  'compositionstart',
  'compositionupdate',
  'compositionend',
  'pointerdown',
  'pointermove',
  'pointerup',
  'pointercancel',
  'touchstart',
  'touchmove',
  'touchend',
  'touchcancel',
  'mousedown',
  'mousemove',
  'mouseup',
  'click',
  'dblclick',
] as const;

/**
 * `dragover` is left alone — cancelling it is what would allow a drop.
 */
const ALWAYS_BLOCKED = ['copy', 'cut', 'paste', 'drop', 'dragstart', 'contextmenu', 'gesturestart', 'gesturechange'] as const;

const SELECT_START = 'selectstart';

const INPUT_SET: ReadonlySet<string> = new Set(INPUT_EVENTS);
const ALWAYS_SET: ReadonlySet<string> = new Set(ALWAYS_BLOCKED);

export function blocksEvent(e: { type: string; isTrusted: boolean; editable: boolean }): boolean {
  if (ALWAYS_SET.has(e.type)) return true;
  if (e.type === SELECT_START) return !e.editable;
  return !e.isTrusted && INPUT_SET.has(e.type);
}

function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as { tagName?: unknown; isContentEditable?: unknown } | null;
  if (!el) return false;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable === true;
}

export function installGuard(target: EventTarget, isEditable: (t: EventTarget | null) => boolean = isEditableTarget): void {
  const onEvent = (e: Event) => {
    if (!blocksEvent({ type: e.type, isTrusted: e.isTrusted, editable: isEditable(e.target) })) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  for (const type of [...INPUT_EVENTS, ...ALWAYS_BLOCKED, SELECT_START]) {
    target.addEventListener(type, onEvent, { capture: true });
  }
}

function alreadyPinned(owner: object, key: string): boolean {
  const current = Object.getOwnPropertyDescriptor(owner, key);
  return current !== undefined && !current.configurable && !current.writable;
}

export function lockGlobals(entries: readonly (readonly [object, string])[]): void {
  for (const [owner, key] of entries) {
    const value = (owner as Record<string, unknown>)[key];
    if (typeof value !== 'function' && (typeof value !== 'object' || value === null)) continue;
    if (alreadyPinned(owner, key)) continue;
    Object.defineProperty(owner, key, { value, writable: false, configurable: false });
  }
}

const guarded = new WeakSet<object>();

const CLOCKS_AND_DICE = [
  ['performance', 'now'],
  ['Date', 'now'],
  ['Math', 'random'],
] as const;

const TIMERS = ['requestAnimationFrame', 'setTimeout', 'setInterval'] as const;

function pinsFor(win: Window): (readonly [object, string])[] {
  const globals = win as unknown as Record<string, unknown>;
  const pins: (readonly [object, string])[] = [];
  for (const [name, member] of CLOCKS_AND_DICE) {
    const owner = globals[name];
    if ((typeof owner === 'object' || typeof owner === 'function') && owner !== null) pins.push([owner, member]);
    pins.push([win, name]);
  }
  for (const name of TIMERS) pins.push([win, name]);
  return pins;
}

function guardWindow(win: Window): void {
  if (guarded.has(win)) return;
  guarded.add(win);
  installGuard(win);
  lockGlobals(pinsFor(win));
}

/**
 * The page's guard. Idempotent: a second call on the same window does nothing.
 */
export function installPageGuard(): void {
  if (typeof window === 'undefined') return;
  guardWindow(window);
}
