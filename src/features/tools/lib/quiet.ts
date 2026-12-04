import type { Ghosted } from '../types';

/**
 * Gone quiet: an application has gone quiet after 3 weeks with no news (Ghosted's Gone quiet
 * list); longer, or after an unanswered follow-up, it's a ghost (its Ghosted list). Tidy up and
 * Your search count both, under the same words.
 */
export function goneQuietCount(data: Pick<Ghosted, 'ghosted' | 'fading'> | null | undefined): number {
  return data ? data.ghosted.length + data.fading.length : 0;
}

/** "1 has gone quiet", "3 have gone quiet". */
export const goneQuietLine = (count: number) => `${count} ${count === 1 ? 'has' : 'have'} gone quiet`;
