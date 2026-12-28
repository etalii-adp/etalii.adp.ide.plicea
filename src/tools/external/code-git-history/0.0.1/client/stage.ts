/* The player of a history: it reads the course of the history and its commits from the service, part after part and
   ahead of where it is, lets time go by and plays the commits in the scene, and looks at the scene the way that was
   chosen. It knows its canvas and nothing else of the page; what a person sees around the picture is told in `says`,
   and is what the hook of the view (opened.ts) draws. */
import type { Commit, Course, SizedFile, Touched } from '../format/history';

/** The ways the picture is looked at. */
export const MODES = [
  { mode: 'all', label: 'Fit All', icon: 'full-screen', title: 'Keep the whole repository in view' },
  {
    mode: 'track',
    label: 'Track Changes',
    icon: 'target',
    title: 'Follow everyone who is at work, and what they change',
  },
  { mode: 'latest', label: 'Fit Latest Changes', icon: 'commit', title: 'Keep the files of the last commit in view' },
  {
    mode: 'person',
    label: 'Follow Contributor',
    icon: 'user',
    title: 'Follow the selected contributor, or else the busiest',
  },
  { mode: 'manual', label: 'Manual', icon: 'move', title: 'Pan and zoom by hand; panning or zooming starts it too' },
] as const;
export type Mode = (typeof MODES)[number]['mode'];

/** What is asked of the service. */
export interface Asks {
  course: () => Promise<Course>;
  commits: (from: number, count: number) => Promise<Commit[]>;
  files: (at?: number) => Promise<SizedFile[]>;
  touched: (from: number, count: number) => Promise<Touched>;
}
/** What the player tells the page around the picture. */
export interface Says {
  /** something a person sees around the picture is another */
  changed: () => void;
  failed: (error: unknown) => void;
}

export const LIMITS = { least: 0.01, most: 12 };
/* how far a fitted picture is zoomed in at most, and the room left around it */
export const CLOSEST = 2.4;
export const AROUND = 46;
/* how many commits before a moment show who was at work then */
export const BEFORE = 24;
/* the most commits that are played in one frame: more than these wait for the next one */
export const AT_ONCE = 250;
/* a frame that takes longer than this many milliseconds is a slow one */
export const SLOW = 45;
/* A time without commits takes no longer than this, in seconds: what is more of it is skipped. It is the same at every
   speed, or a slower one would skip more and be over sooner. */
export const QUIET = 1.2;
/* whether a person asked their computer for less movement: then the picture is brought into view at once */
export const stillness = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
