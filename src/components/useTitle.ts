import { useEffect } from 'react';

/** Sets the tab title ("Applications · Nudj"). The more specific page's call wins, as it runs last. */
export function useTitle(title: string | undefined) {
  useEffect(() => {
    if (title) document.title = `${title} · Nudj`;
  }, [title]);
}
