import { showToast as show, type ToastInput } from '@/components/Toast';

type Action = { label: string; onClick: () => void };

/** The app-wide toast (components/Toast), with this area's call shape. */
export const showToast = (message: string, action?: Action, onClose?: ToastInput['onClose']) => show({ message, action, onClose });

/** A request that failed: the red toast. */
export const showErrorToast = (message: string) => show({ message, tone: 'error' });
