// Types that live in nudj-expo's services, copied here so src/types has no app imports.
export const SEARCH_STATUSES = ['actively_looking', 'open_to_offers', 'not_looking'] as const;
export type SearchStatus = (typeof SEARCH_STATUSES)[number];

export type PrepProgress = { done: number; total: number; ready: boolean; started: boolean };
