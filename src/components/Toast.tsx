import { useEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';

import styles from './Toast.module.css';

export type ToastCloseReason = 'timeout' | 'action' | 'dismiss' | 'replaced';
export type ToastInput = {
  message: string;
  tone?: 'error';
  action?: { label: string; onClick: () => void };
  /** Called once when the toast goes, with why. 'action' means its action (Undo) was pressed. */
  onClose?: (reason: ToastCloseReason) => void;
};
type Toast = ToastInput & { id: number };

// The one toast for the whole app: a new one replaces the last. Kept outside React so it
// survives a route change or a dialog closing.
let current: Toast | null = null;
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function showToast(toast: ToastInput) {
  const previous = current;
  current = { ...toast, id: nextId++ };
  emit();
  previous?.onClose?.('replaced');
}

/** Close whatever toast is showing, e.g. when the thing it refers to is being replaced. */
export function hideToast() {
  if (current) hide(current.id, 'dismiss');
}

function hide(id: number, reason: ToastCloseReason) {
  if (current?.id !== id) return;
  const closing = current;
  current = null;
  emit();
  closing.onClose?.(reason);
}

// How the user last acted, so a focus rescue only lands in the toast for keyboard users.
let lastInput: 'keyboard' | 'pointer' = 'pointer';
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', () => (lastInput = 'keyboard'), true);
  window.addEventListener('pointerdown', () => (lastInput = 'pointer'), true);
}

// A modal <dialog> makes the rest of the page inert, a top-layer popover included, so the toast
// is rendered inside the topmost open dialog while there is one.
const topDialog = () => [...document.querySelectorAll('dialog[open]')].filter((d) => d.matches(':modal')).pop() ?? null;
const subscribeDialogs = (l: () => void) => {
  window.addEventListener('dialogschange', l);
  return () => window.removeEventListener('dialogschange', l);
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/**
 * Rendered once, by App. The region is a manual popover so it sits in the top layer,
 * above an open <dialog> and its backdrop. The live region stays mounted so screen
 * readers announce every message.
 */
export function ToastHost() {
  const toast = useSyncExternalStore(subscribe, () => current);
  const dialog = useSyncExternalStore(subscribeDialogs, topDialog);
  const region = useRef<HTMLDivElement>(null);
  const paused = useRef(false);
  // Set while we move focus into the toast ourselves, so that focus doesn't pause its timer.
  const rescuing = useRef(false);

  // When the action that raised the toast removed the focused element (a ticked row, an archived
  // application), focus would fall to the page. Keyboard users get the toast's action (Undo),
  // without pausing it; pointer users get the page's main content.
  // When the toast then goes with focus inside it, hand focus back to the page's main content.
  useEffect(() => {
    if (!toast) {
      if (region.current?.contains(document.activeElement) || document.activeElement === document.body)
        document.getElementById('main')?.focus({ preventScroll: true });
      return;
    }
    const t = setTimeout(() => {
      const lost = !document.activeElement || document.activeElement === document.body;
      if (!lost) return;
      const button = region.current?.querySelector<HTMLElement>('button');
      if (lastInput === 'keyboard' && button) {
        rescuing.current = true;
        button.focus({ preventScroll: true });
        rescuing.current = false;
      } else {
        document.getElementById('main')?.focus({ preventScroll: true });
      }
    }, 50);
    return () => clearTimeout(t);
  }, [toast]);

  // Re-show on every toast so it goes above whatever entered the top layer since.
  useEffect(() => {
    const el = region.current as (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void }) | null;
    if (!el?.showPopover) return;
    try {
      if (el.matches(':popover-open')) el.hidePopover!();
      if (toast) el.showPopover();
    } catch {
      /* popover unsupported: the fixed position still works */
    }
  }, [toast, dialog]);

  useEffect(() => {
    if (!toast) return;
    let left = toast.action ? 7000 : 4000;
    let started = Date.now();
    let timer = setTimeout(() => hide(toast.id, 'timeout'), left);
    const el = region.current;
    const pause = () => {
      if (paused.current || rescuing.current) return;
      paused.current = true;
      clearTimeout(timer);
      left -= Date.now() - started;
    };
    const resume = () => {
      if (!paused.current || el?.matches(':hover') || el?.contains(document.activeElement)) return;
      paused.current = false;
      started = Date.now();
      timer = setTimeout(() => hide(toast.id, 'timeout'), Math.max(left, 1500));
    };
    el?.addEventListener('pointerenter', pause);
    el?.addEventListener('focusin', pause);
    el?.addEventListener('pointerleave', resume);
    const onFocusOut = () => setTimeout(resume);
    el?.addEventListener('focusout', onFocusOut);
    return () => {
      paused.current = false;
      clearTimeout(timer);
      el?.removeEventListener('pointerenter', pause);
      el?.removeEventListener('focusin', pause);
      el?.removeEventListener('pointerleave', resume);
      el?.removeEventListener('focusout', onFocusOut);
    };
  }, [toast, dialog]);

  return createPortal(
    <div ref={region} {...{ popover: 'manual' }} className={styles.region} role="status" aria-live="polite">
      {toast && (
        <div key={toast.id} className={`${styles.toast} ${toast.tone === 'error' ? styles.error : ''}`}>
          <span className={styles.message}>{toast.message}</span>
          {toast.action && (
            <button
              type="button"
              className={styles.action}
              onClick={() => {
                toast.action!.onClick();
                hide(toast.id, 'action');
              }}>
              {toast.action.label}
            </button>
          )}
          <button type="button" className={styles.close} aria-label="Dismiss" onClick={() => hide(toast.id, 'dismiss')}>
            ×
          </button>
        </div>
      )}
    </div>,
    dialog ?? document.body,
  );
}
