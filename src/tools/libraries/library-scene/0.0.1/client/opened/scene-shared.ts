/* What the parts of the page of a scene share. */
import type { HandleMode } from '../viewport';
import type { KeyScope, Presence, Shown } from '../../../../../../core/client/portal/tool/kit';
import type { Box, Clip, Row, Section } from '../adapters/adapter';

export const MODES: ReadonlySet<string> = new Set<HandleMode>(['select', 'move', 'turn', 'scale']);

export type SceneShown = Shown<Box>;

export interface Timed {
  readonly clip: string;
  readonly seconds: number;
  readonly playing: boolean;
}

/* what the template draws */
export interface SceneLooks {
  readonly word: string;
  /* why nothing is drawn, where that is so */
  readonly unreadable: string | undefined;
  readonly sections: readonly Section[];
  readonly section: Section | undefined;
  readonly choose: (id: string) => void;
  readonly ids: readonly string[];
  readonly rowPressed: (row: Row, event: MouseEvent) => void;
  readonly rowMenu: (row: Row, event: MouseEvent) => void;
  readonly room: (element: HTMLDivElement | null) => void;
  readonly keys: KeyScope;
  /* what the viewport says over itself: that it is loading, or what could not be shown */
  readonly note: string;
  readonly summary: string;
  readonly frame: () => void;
  readonly cameras: ReadonlyArray<{ id: string; label: string }>;
  readonly through: string;
  readonly lookThrough: (camera: string) => void;
  readonly clips: readonly Clip[];
  readonly timed: Timed;
  /* the keys of what is selected, as moments in seconds; whether one is at the moment that shows; setting one there,
     taking it away, and going to the one before or after. Nothing where the format keeps no keys */
  readonly keyed: {
    readonly at: readonly number[];
    readonly here: boolean;
    readonly takes: boolean;
    readonly toggle: () => void;
    readonly go: (by: -1 | 1) => void;
  } | null;
  readonly said: string;
  /* what is said under the picture: what a click said, or what the moment that shows says */
  readonly caption: string;
  readonly play: () => void;
  readonly seek: (seconds: number) => void;
  readonly clip: (id: string) => void;
  readonly shared: Presence | null;
  readonly follow: (id: string | null) => void;
  /* who else has a row selected, by the key of the row */
  readonly others: ReadonlyMap<string, ReadonlyArray<{ name: string; colour: string }>>;
  readonly wide: number;
  readonly resize: (event: PointerEvent) => void;
}

export const lookName = (id: string, what: string): string => `scene-${what}:${id}`;
