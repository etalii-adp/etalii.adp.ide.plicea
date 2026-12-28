/* What the page of an SVG drawing keeps: what is selected, dragged and typed, and what the others look at. */
import { type Dispatch, type StateUpdater, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Paper } from '../drawing/paper';
import { followElements, movedKey } from '../follow';
import {
  type Change,
  type HeldSelect,
  type Item,
  type MenuEntry,
  type Presence,
  SELECT,
  type Selecting,
  type ToolHost,
  type ToolboxGroup,
  selectingOf,
  showMiddle,
  useFollowed,
  useHeldSelect,
} from '../../../../../../core/client/portal/tool/kit';
import type { SvgBox } from '../../document';
import { type Live, type SvgShown, type Together, type Typing, asksNoPicture, movedLive } from '../opened';
import type { Anchor } from '../drawing/draw';
import { IDENTITY, type Point, inverse, times, writeTransform } from '../../format/matrix';
import { type ReadSvg, measuredBy, readOf } from '../shared';
import { type SvgDocument, matrixIn, ownMatrix, viewOf } from '../../format/read';
import { topmost } from '../../format/transform';
import { writeSegments } from '../../format/path';
import type { SvgFinding } from '../../format/findings';
import type { RefObject } from 'preact';

/** What the other parts of the page take from here. */
export interface SvgState {
  readonly doc: { readonly text: string } | null;
  readonly read: ReadSvg | null;
  readonly host: ToolHost;
  readonly document: SvgDocument | undefined;
  readonly findings: readonly SvgFinding[];
  readonly plane: RefObject<HTMLDivElement | null>;
  readonly scope: string;
  readonly selecting: Selecting;
  readonly locked: boolean;
  readonly way: string | undefined;
  readonly picked: string;
  readonly chosen: RefObject<string>;
  readonly change: Change<SvgBox>;
  readonly item: Item;
  readonly choose: ((way: string) => void) | undefined;
  readonly paper: RefObject<Paper | null>;
  readonly enter: (value: string) => void;
  readonly pick: (element: string) => void;
  readonly drag: (value: Live | null) => void;
  readonly held: HeldSelect;
  readonly type: (value: Typing | null) => void;
  readonly draw: Dispatch<StateUpdater<{ d: string } | null>>;
  readonly anchors: readonly Anchor[];
  readonly place: Dispatch<StateUpdater<readonly Anchor[]>>;
  readonly point: Dispatch<StateUpdater<Point | null>>;
  readonly live: Live | null;
  readonly mark: (value: { key: string; segment: number } | null) => void;
  readonly typing: Typing | null;
  readonly shared: Presence | null;
  readonly together: Together | undefined;
  readonly text: string;
  readonly marked: { key: string; segment: number } | null;
  readonly latest: RefObject<() => MenuEntry[]>;
  readonly groups: readonly ToolboxGroup[];
  readonly pointer: Point | null;
  readonly sketch: { d: string } | null;
  readonly sheet: RefObject<HTMLDivElement | null>;
}

/** What the page of an SVG drawing keeps: what is selected, dragged and typed, and what the others look at. */
export function useSvgState(shown: SvgShown): SvgState {
  const { host, item, doc, picked, pick, locked, change, way, choose, together, groups } = shown;
  const [, again] = useState(0);
  useEffect(
    () =>
      together?.watch(() => {
        again(times => times + 1);
      }),
    [item.id],
  );
  const shared = together?.presence() ?? null;
  const plane = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const paper = useRef<Paper | null>(null);
  /* what is selected as it was drawn last, which a change that is still being kept looks at */
  const chosen = useRef('');
  chosen.current = picked;
  /* the group that is worked in, which a double click goes into */
  const following = { doc, follow: followElements };
  const [scope, enter] = useFollowed({ ...following, first: '' }, (key, at) => at(key) ?? '');
  const [live, drag] = useFollowed<SvgBox, Live | null>({ ...following, first: null }, (was, at) => movedLive(was, at));
  const [sketch, draw] = useState<{ d: string } | null>(null);
  const [anchors, place] = useState<readonly Anchor[]>([]);
  const [pointer, point] = useState<Point | null>(null);
  const [typing, type] = useFollowed<SvgBox, Typing | null>({ ...following, first: null }, (was, at) =>
    was?.key === undefined ? was : movedKey(was, at),
  );
  const [marked, mark] = useFollowed<SvgBox, { key: string; segment: number } | null>(
    { ...following, first: null },
    (was, at) => was && movedKey(was, at),
  );
  /* what can be done to what is selected, as it was drawn last */
  const latest = useRef<() => MenuEntry[]>(() => []);
  /* counted up once the browser drew the drawing, so that what lies over it is placed by where things are */
  const [, measuredAgain] = useState(0);
  const held = useHeldSelect(() => ({
    way: way ?? SELECT,
    locked,
    busy: live !== null || sketch !== null || anchors.length > 0,
    choose: to => choose?.(to),
  }));
  const selecting = selectingOf({ picked, pick, change, locked }, () => undefined, { held });
  const read = doc ? readOf(doc.text) : null;
  const document = read?.document;
  const findings = read?.findings ?? [];
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(({ severity, message, line, element }) => ({
        severity,
        message: `${message} (line ${line})`,
        ...(element === undefined
          ? {}
          : {
              select: () => {
                pick(element);
              },
            }),
      })),
    );
  });
  useEffect(
    () => () => {
      host.problems.report(item, []);
    },
    [item.id],
  );
  useEffect(() => {
    if (shared) {
      together?.report({ selection: [...selecting.ids] });
    }
  }, [!!shared, picked]);
  const followed = shared?.following?.view;
  useLayoutEffect(() => {
    const surface = plane.current?.closest<HTMLElement>('.surf');
    if (followed && surface) {
      showMiddle(surface, item.id, followed);
    }
  }, [followed?.x, followed?.y]);
  /* the drawing is drawn before what lies over it is measured; what is dragged is shown where it would go */
  const text = doc?.text ?? '';
  useLayoutEffect(() => {
    if (!sheet.current || !read?.tree || !document?.root) {
      paper.current = null;
      return;
    }
    if (paper.current?.host !== sheet.current) {
      paper.current = new Paper(sheet.current);
    }
    const drawn = paper.current;
    drawn.draw(read.tree, viewOf(document.root), live !== null);
    if (live && 'keys' in live) {
      for (const node of topmost(document, live.keys)) {
        const outside = matrixIn(document, node.parent);
        const own = ownMatrix(document, node) ?? IDENTITY;
        const back = inverse(outside) ?? IDENTITY;
        const to = live.within ? times(own, live.m) : times(times(times(back, live.m), outside), own);
        drawn.show(node.key, { transform: writeTransform(to, 8) });
      }
    } else if (live) {
      const node = document.byKey.get(live.key);
      const points = live.segments.filter(one => one.type !== 'Z').map(one => `${one.to.x},${one.to.y}`);
      const [from, to] = [live.segments[0]?.to, live.segments[1]?.to];
      if (node?.local === 'line' && from && to) {
        drawn.show(live.key, { x1: `${from.x}`, y1: `${from.y}`, x2: `${to.x}`, y2: `${to.y}` });
      } else {
        drawn.show(live.key, { d: writeSegments(live.segments, 8), points: points.join(' ') });
      }
    }
    measuredBy(text, key => drawn.placed(key));
    measuredAgain(count => count + 1);
  }, [text, live, scope]);
  /* a font that arrives later moves the texts */
  useEffect(() => {
    let gone = false;
    void globalThis.document.fonts.ready.then(() => {
      if (!gone) {
        measuredAgain(count => count + 1);
      }
    });
    return () => {
      gone = true;
    };
  }, [item.id]);
  useEffect(
    () => () => {
      asksNoPicture(item.id);
    },
    [item.id],
  );
  /* what is being drawn is let go where another way is chosen, before a press can start anew: later than that it would
     take the first place of a path away again */
  useLayoutEffect(() => {
    place([]);
    draw(null);
    mark(null);
  }, [way, item.id]);
  return {
    doc,
    read,
    host,
    document,
    findings,
    plane,
    scope,
    selecting,
    locked,
    way,
    picked,
    chosen,
    change,
    item,
    choose,
    paper,
    enter,
    pick,
    drag,
    held,
    type,
    draw,
    anchors,
    place,
    point,
    live,
    mark,
    typing,
    shared,
    together,
    text,
    marked,
    latest,
    groups,
    pointer,
    sketch,
    sheet,
  };
}
