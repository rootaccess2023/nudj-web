import { useEffect, useId, useRef, type ReactNode } from 'react';

import { CloseIcon } from '@/components/icons';
import styles from './Dialog.module.css';

// Where focus starts: an element marked autoFocus / data-autofocus, else the first field, else the
// footer's first button (Cancel on a confirm) — never the close button.
// Open dialogs, newest last. A dialog opened over another (Discard changes?) hides the one below.
const stack: HTMLDialogElement[] = [];
const restack = () => {
  stack.forEach((d, i) => d.toggleAttribute('data-covered', i < stack.length - 1));
  window.dispatchEvent(new Event('dialogschange')); // the toast moves into the top dialog
};

const FIELD = 'input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled])';

/**
 * A modal over the page (the app's bottom sheets). Uses <dialog>, so focus is
 * trapped and Esc closes it; a click on the backdrop closes it too.
 */
export function Dialog({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement as HTMLElement | null;
    if (!dialog.open) dialog.showModal();
    stack.push(dialog);
    restack();
    const target =
      dialog.querySelector<HTMLElement>('[autofocus], [data-autofocus]') ??
      dialog.querySelector<HTMLElement>(`.${styles.body} :is(${FIELD})`) ??
      dialog.querySelector<HTMLElement>(`.${styles.foot} button`) ??
      dialog.querySelector<HTMLElement>(`.${styles.panel}`);
    target?.focus({ preventScroll: true });
    // Give focus back to what opened it.
    return () => {
      stack.splice(stack.indexOf(dialog), 1);
      restack();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}>
      <div className={styles.panel} tabIndex={-1}>
        <header className={styles.head}>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
            <CloseIcon />
          </button>
        </header>
        <div className={styles.body}>{children}</div>
        {footer && <footer className={styles.foot}>{footer}</footer>}
      </div>
    </dialog>
  );
}

/** "Discard changes?" and other yes/no questions. Focus starts on Cancel. */
export function ConfirmDialog({
  title, message, confirm, destructive = true, onConfirm, onCancel,
}: {
  title: string;
  message: ReactNode;
  confirm: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog
      title={title}
      onClose={onCancel}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onCancel}>Cancel</button>
          <button type="button" className={`btn ${destructive ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm}>
            {confirm}
          </button>
        </>
      }>
      <p style={{ margin: 0 }} className="muted">{message}</p>
    </Dialog>
  );
}
