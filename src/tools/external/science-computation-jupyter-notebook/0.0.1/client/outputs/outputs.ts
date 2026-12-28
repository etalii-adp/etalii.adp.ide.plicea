/* What an output of a cell is drawn with: the style of the frame HTML is drawn in and how high it is, a value as text, and
   the kind of a bundle that shows. */
import type { RefObject } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Bundle } from '../../format/model';
import { kindsOf, shownKindOf } from '../../format/outputs';

/* how the frame draws what it holds: as the page does, light or dark, and on no ground of its own */
export const frameStyle = (dark: boolean): string =>
  `:root{color-scheme:${dark ? 'dark' : 'light'}}body{margin:0;font:13px/1.45 system-ui,sans-serif;color:${dark ? '#dcdcdc' : '#1f1f1f'};background:transparent;overflow-x:auto}` +
  `table{border-collapse:collapse;font-size:12px}th,td{padding:3px 8px;border-bottom:1px solid ${dark ? '#444' : '#ddd'};text-align:right}th{font-weight:600}` +
  `tbody tr:nth-child(odd){background:${dark ? '#2b2b2b' : '#f5f5f5'}}a{color:inherit}`;

export const textOf = (value: unknown): string => (typeof value === 'string' ? value : JSON.stringify(value, null, 1));

/** The frame an output of HTML is drawn in, as high as what it holds. */
export function useClosedHtml(html: string): {
  frame: RefObject<HTMLIFrameElement | null>;
  height: number;
  measure: () => void;
} {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(40);
  const measure = (): void => {
    const body = frame.current?.contentDocument?.documentElement;
    if (body) {
      setHeight(Math.min(Math.max(body.scrollHeight, 20), 1200));
    }
  };
  useLayoutEffect(measure, [html]);
  return { frame, height, measure };
}

/** The kinds a bundle holds, and the one that shows: the one that was chosen, else the richest. */
export function useBundle(data: Bundle): {
  kinds: ReturnType<typeof kindsOf>;
  kind: string | undefined;
  choose: (kind: string) => void;
} {
  const kinds = kindsOf(data);
  const [chosen, choose] = useState<string | undefined>(undefined);
  return { kinds, kind: chosen && kinds.includes(chosen) ? chosen : shownKindOf(data), choose };
}

/* the page an HTML output is drawn in: no script, nothing from the network, pictures only as data */
export const POLICY = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:";
