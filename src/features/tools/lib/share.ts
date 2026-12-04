/**
 * Share jobs to Nudj's guide: the app's three ways in (features/share-guide/flows.ts) and where
 * sharing works (sources.ts), with iPhone's copy — the screenshots are from iPhone.
 */
import browser1 from '../share/browser-1.jpg';
import browser2 from '../share/browser-2.jpg';
import browser3 from '../share/browser-3.jpg';
import browser4 from '../share/browser-4.jpg';
import indeed1 from '../share/indeed-1.jpg';
import indeed2 from '../share/indeed-2.jpg';
import indeed3 from '../share/indeed-3.jpg';
import indeed4 from '../share/indeed-4.jpg';
import indeed5 from '../share/indeed-5.jpg';
import linkedin1 from '../share/linkedin-1.jpg';
import linkedin2 from '../share/linkedin-2.jpg';
import linkedin3 from '../share/linkedin-3.jpg';
import linkedin4 from '../share/linkedin-4.jpg';

export type ShareStep = {
  text: string;
  /** Seconds on screen in the demo. */
  seconds: number;
  /** Tapping Nudj in the share sheet: says what to do when Nudj isn't there. */
  findNudj?: boolean;
  image: string;
  /** Where to tap, as fractions of the screenshot. */
  tap?: { x: number; y: number };
  /** The caption goes at the top when what to tap is at the bottom. */
  captionTop?: boolean;
};

export type ShareFlow = {
  id: 'app' | 'link-only' | 'browser';
  tab: string;
  sites: string;
  /** Example apps, shown as tiles; none for the browser. */
  apps: string[];
  steps: ShareStep[];
  fallback?: { text: string; label: string; flow: ShareFlow['id'] };
};

export const FIND_NUDJ = 'Not there? Scroll the apps, then tap More.';

export const SETUP_STEPS = [
  'Open the share sheet and scroll the row of apps to the end.',
  'Tap More, then Edit.',
  'Add Nudj to Favorites and drag it to the top.',
];

export const SHARE_FLOWS: ShareFlow[] = [
  {
    id: 'app',
    tab: 'Job apps',
    sites: 'Like LinkedIn: sends the full details',
    apps: ['LinkedIn'],
    steps: [
      { text: 'Open the job, then tap ⋯', seconds: 3, image: linkedin1, tap: { x: 0.944, y: 0.109 } },
      { text: 'Tap Share', seconds: 2.5, image: linkedin2, tap: { x: 0.065, y: 0.754 } },
      { text: 'Tap Nudj', seconds: 2.5, findNudj: true, image: linkedin3, tap: { x: 0.836, y: 0.135 } },
      { text: 'It’s filled in for you', seconds: 3.5, image: linkedin4 },
    ],
  },
  {
    id: 'link-only',
    tab: 'Link-only apps',
    sites: 'Like Indeed: sends just the link',
    apps: ['Indeed', 'SEEK', 'Glassdoor'],
    steps: [
      { text: 'Open the job, then tap Share', seconds: 3, image: indeed1, tap: { x: 0.823, y: 0.081 } },
      { text: 'Tap Nudj', seconds: 2.5, findNudj: true, image: indeed2, tap: { x: 0.836, y: 0.108 } },
      { text: 'Tap Fill in from the job page', seconds: 3, image: indeed3, tap: { x: 0.498, y: 0.737 } },
      { text: 'Nudj reads the job page', seconds: 3, image: indeed4 },
      { text: 'It’s filled in for you', seconds: 3.5, image: indeed5 },
    ],
    fallback: {
      text: 'Some sites don’t let Nudj open the page. If the details stay empty, open the job in your browser and share it from there.',
      label: 'See the browser way',
      flow: 'browser',
    },
  },
  {
    id: 'browser',
    tab: 'Browser',
    sites: 'Any job site or careers page',
    apps: [],
    steps: [
      { text: 'Tap ≡ in the address bar', seconds: 3, image: browser1, tap: { x: 0.267, y: 0.867 }, captionTop: true },
      { text: 'Tap Share', seconds: 2.5, image: browser2, tap: { x: 0.284, y: 0.339 } },
      { text: 'Tap Nudj', seconds: 2.5, findNudj: true, image: browser3, tap: { x: 0.826, y: 0.496 } },
      { text: 'It’s filled in for you', seconds: 3.5, image: browser4 },
    ],
  },
];

/** Each step's start, and the flow's length, in seconds. */
export function timeline(flow: ShareFlow): { starts: number[]; total: number } {
  const starts: number[] = [];
  let at = 0;
  for (const step of flow.steps) {
    starts.push(at);
    at += step.seconds;
  }
  return { starts, total: at };
}

/** `via`: for a link-only app, where the details come from (the app itself sends only the link). */
export type ShareSource = { name: string; fills: string[]; soon?: string; how: string; via?: string };
export type ShareSourceGroup = { label: string; sources: ShareSource[] };

const ALL = ['Title', 'Company', 'Location'];
const EVERYTHING = ['Usually everything'];
const LINK_ONLY = 'The app shares only the link. Share from your browser for the details.';

export const SHARE_SOURCE_GROUPS: ShareSourceGroup[] = [
  { label: 'Job apps', sources: [{ name: 'LinkedIn', fills: ALL, how: 'In the app: tap ⋯, then Share, then Nudj.' }] },
  {
    label: 'Link-only apps',
    sources: [
      { name: 'Indeed', fills: ALL, via: 'Via your browser', how: 'In the app: Share, then Nudj, then tap Fill in from the job page. Or share from your browser.' },
      { name: 'Glassdoor', fills: ALL, via: 'Via your browser', how: LINK_ONLY },
      { name: 'SEEK', fills: ['Title', 'Location'], soon: 'Company soon', via: 'Via your browser', how: LINK_ONLY },
    ],
  },
  {
    label: 'Browser',
    sources: [
      { name: 'Safari and other browsers', fills: EVERYTHING, how: 'Share the job page. In Safari, Share may be behind ≡ in the address bar.' },
      { name: 'Careers sites', fills: EVERYTHING, how: 'Greenhouse, Lever, Workday and most others. Share from any browser.' },
    ],
  },
];

export const NOT_SUPPORTED = ['Screenshots', 'PDFs', 'Text without a link'] as const;

export const SMALL_PRINT = {
  tip: 'for the most details on iPhone, open the job in Safari and share from there.',
  screenshots: 'Screenshots are from iPhone. Sharing also works on Android; the job link always comes through.',
};
