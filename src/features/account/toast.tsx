import { showToast as show } from '@/components/Toast';

type Action = { label: string; onClick: () => void };

/** The app-wide toast (components/Toast), with this area's call shape. */
export const showToast = (message: string, action?: Action) => show({ message, action });

/** Kept for existing callers: the app-wide host renders toasts now. */
export const Toaster = () => null;
