import { useEffect, useRef } from 'react';

type Handler = (() => void) | false | null | undefined;
/** By key position, so they work while the keyboard is in Arabic: "Enter", "Escape", "Digit1", "KeyC", "Ctrl+Slash". */
export type Keys = Record<string, Handler>;

/** Where a field that gets the focus does not cover half the screen with a keyboard. */
export const hasKeyboard = () => matchMedia('(pointer: fine)').matches;

const isField = (el: Element | null) => el instanceof HTMLElement && el.matches('input, textarea, [contenteditable]');

export function useKeys(keys: Keys) {
  const latest = useRef(keys);
  useEffect(() => void (latest.current = keys));
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.isComposing || event.repeat || event.altKey) return;
      const target = event.target instanceof Element ? event.target : null;
      // Enter does nothing to a chosen option, so it can go on with the page.
      const onOption = event.key === 'Enter' && target?.closest('[role=radio]');
      if (event.defaultPrevented && !onOption) return;
      // A dialog or a popover answers its own keys.
      if (document.querySelector('[data-layer]')) return;
      const code = event.code.replace('NumpadEnter', 'Enter').replace(/^Numpad(\d)$/, 'Digit$1');
      const withCtrl = event.ctrlKey || event.metaKey;
      const run = latest.current[withCtrl ? `Ctrl+${code}` : code];
      if (!run) return;
      if (!withCtrl && code !== 'Escape' && isField(target)) return;
      // Enter and Space on a button press that button.
      if (!withCtrl && (code === 'Enter' || code === 'Space') && !onOption && target?.closest('button, a')) return;
      event.preventDefault();
      run();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
