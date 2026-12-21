import type { Input } from './engine';

export function bindInput(el: HTMLElement, press: (i: Input) => void): () => void {
  const held = new Map<number, 'jump' | 'duck'>();

  const onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const rect = el.getBoundingClientRect();
    const action = e.clientX < rect.left + rect.width / 2 ? 'duck' : 'jump';
    held.set(e.pointerId, action);
    press(action);
  };
  const onUp = (e: PointerEvent) => {
    const action = held.get(e.pointerId);
    if (!action) return;
    held.delete(e.pointerId);
    press(action === 'jump' ? 'jumpEnd' : 'duckEnd');
  };

  const keyAction = (code: string): 'jump' | 'duck' | null =>
    code === 'Space' || code === 'ArrowUp' || code === 'KeyW'
      ? 'jump'
      : code === 'ArrowDown' || code === 'KeyS'
        ? 'duck'
        : null;
  const onKeyDown = (e: KeyboardEvent) => {
    const action = keyAction(e.code);
    if (!action || (e.target instanceof Element && e.target.closest('button'))) return;
    e.preventDefault();
    if (!e.repeat) press(action);
  };
  const onKeyUp = (e: KeyboardEvent) => {
    const action = keyAction(e.code);
    if (action) press(action === 'jump' ? 'jumpEnd' : 'duckEnd');
  };
  // A key released while the page has no focus never arrives, so a held duck or jump would stay on.
  const onBlur = () => {
    held.clear();
    press('jumpEnd');
    press('duckEnd');
  };
  const noMenu = (e: Event) => e.preventDefault();

  el.addEventListener('pointerdown', onDown);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  el.addEventListener('contextmenu', noMenu);
  return () => {
    el.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    el.removeEventListener('contextmenu', noMenu);
  };
}
