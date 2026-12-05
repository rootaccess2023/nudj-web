import { showToast as show } from '@/components/Toast';

type Toast = { message: string; tone?: 'error'; action?: { label: string; onPress: () => void } };

/** The app-wide toast (components/Toast), with this area's call shape. */
export const showToast = ({ action, ...rest }: Toast) =>
  show({ ...rest, action: action && { label: action.label, onClick: action.onPress } });

/**
 * After a one-tap change made from the keyboard: focus moves to the toast's
 * Undo, so Undo is one key away and the toast holds while it has focus. It
 * moves after a beat (past the Mark sent repeat guard), so a quick double
 * Enter neither ticks off the next row nor undoes the first.
 */
export function focusToastAction(after = 650) {
  setTimeout(() => document.querySelector<HTMLElement>('[role="status"][aria-live] button')?.focus({ preventScroll: true }), after);
}
