import { showToast as show } from '@/components/Toast';

type Toast = { message: string; tone?: 'error'; action?: { label: string; onPress: () => void } };

/** The app-wide toast (components/Toast), with this area's call shape. */
export const showToast = ({ action, message, ...rest }: Toast) =>
  show({ ...rest, message: rest.tone === 'error' ? message.replace(/\.$/, '') : message, action: action && { label: action.label, onClick: action.onPress } });

/** Kept for existing callers: the app-wide host renders toasts now. */
export const Toasts = () => null;
