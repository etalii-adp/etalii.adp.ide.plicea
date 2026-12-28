/* What the canvas of an SVG drawing does: drawing, choosing, moving, sizing and typing. */
import {
  ARROWS,
  COPIED_OF,
  type DrawnSvgDrawing,
  GROUND,
  GROUNDS,
  type Ground,
  type Live,
  MOST_BOXES,
  type SvgShown,
  type Typing,
  asksNoPicture,
  asksPictureOf,
  fromPlane,
  movedLive,
  pageHandles,
  pageOf,
  pictureOf,
  swallowClick,
  titled,
  toPageMatrix,
  topKeys,
} from './opened';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Paper, type Placed } from './drawing/paper';
import { type Anchor, dragged, outline, pathThrough } from './drawing/draw';
import {
  type Box,
  IDENTITY,
  type Matrix,
  type Point,
  angleOf,
  boxOf,
  boxOnto,
  inverse,
  middleOf,
  moved,
  onto,
  said,
  scaled,
  times,
  turned,
  writeTransform,
} from '../format/matrix';
import {
  type Edits,
  KEYS,
  type KeyScope,
  type MenuEntry,
  type Named,
  SELECT,
  addsToSelection,
  follow,
  idsOf,
  joined,
  middleOf as sightOf,
  onPlane,
  pickedOf,
  selectingOf,
  showMiddle,
  still,
  take,
  toggled,
  useFollowed,
  useHeldSelect,
  wayOfKey,
} from '../../../../../core/client/portal/tool/kit';
import { followElements, movedKey } from './follow';
import type { SvgBox } from '../document';
import { boxNow, measuredBy, readOf, saidOf } from './shared';
import { type SvgNode, isGroup, isShape, matrixIn, nameOf, ownMatrix, valueOf, viewOf } from '../format/read';
import { each, matrixOf, topmost, transformed } from '../format/transform';
import { type Segment, writeSegments } from '../format/path';
import { present } from '../../../../../core/platform/present';
import { type CopiedSvg, type Edited, added, copied, setText, without } from '../format/elements';
import { type NewShape, addedShape, fitted, pathOf, setPath, toPath } from '../format/edit';
import { lookOf, shapeAt, textSizeOf } from './drawing/primitives';
import { newSvgId } from '../format/write';
import { escaped } from '../../../../libraries/library-xml/0.0.1/public';
import { POINTS, WAYS, drawsNew } from './toolbox';
import {
  type PathPoint,
  nearest,
  pointsOf,
  withCurve,
  withPoint,
  withPointAdded,
  withoutPoint,
} from '../format/path-points';
import { type Handle, frameOf, resizing, turnHandle, turning } from './operations';
import { linesOf } from '../format/geometry';
import { type Ordering, duplicated, grouped, ordered, pasted, ungrouped } from '../format/arrange';
import { boxesOf, lineUps } from './drawing/sheet-of';
import { lengthOf } from '../format/style';

/** What SvgDrawing shows and what its events do, worked out before it is drawn. */
export function useSvgDrawing(shown: SvgShown): DrawnSvgDrawing {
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

  if (!doc || !read) {
    host.shell.edits.takes(() => ({}));
    return { stop: 0 as const };
  }
  if (!document?.root || document.fault || !read.tree) {
    host.shell.edits.takes(() => ({}));
    return { stop: 1 as const, fault: findings[0]?.message ?? '' };
  }

  const root = document.root;
  const view = viewOf(root);
  const page = pageOf(view);
  const zoom = (): number => Number(plane.current?.closest<HTMLElement>('[data-zoom]')?.dataset.zoom) || 1;
  const toPage = (at: Point): Point => ({ x: (at.x - view.x) * page.k, y: (at.y - view.y) * page.k });
  const onPage = (event: { clientX: number; clientY: number }): Point =>
    onPlane(present(plane.current, 'plane.current'), { x: event.clientX, y: event.clientY });
  const placeOf = (event: { clientX: number; clientY: number }): Point => fromPlane(view, onPage(event));
  const inScope = document.byKey.get(scope);
  const parent: SvgNode = inScope && isGroup(inScope) ? inScope : root;
  const ids = selecting.ids.filter(key => document.byKey.get(key)?.parent);
  const nodes = ids.flatMap(key => document.byKey.get(key) ?? []);
  const only = nodes.length === 1 ? nodes[0] : undefined;
  const mode = locked ? SELECT : (way ?? SELECT);
  const no = locked ? 'The drawing cannot be changed.' : null;

  const focusHere = (): void => {
    plane.current?.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
  };
  /* changes the drawing by an operation on its text, as one step of Undo, and selects what it answers */
  const run = (operation: (text: string, named: Named) => string | Edited, keep: string = picked): Promise<void> => {
    if (locked) {
      return Promise.resolve();
    }
    /* a command of a menu leaves the focus with the page, and the keys go on with what it changed */
    if (window.document.activeElement === window.document.body) {
      focusHere();
    }
    let keys = '';
    const before = chosen.current;
    return change(
      (box, named) => {
        const kept = idsOf(keep).flatMap(key => named.at(key) ?? []);
        const done = operation(box.text, named);
        box.text = typeof done === 'string' ? done : done.text;
        keys = pickedOf(typeof done === 'string' ? kept : done.keys);
      },
      /* who selected something else in the meantime keeps that */
      () => (chosen.current === before ? keys : undefined),
    ).catch((error: unknown) => {
      host.problems.failed(item, saidOf(error));
    });
  };
  /* where something new is put: the group that is worked in, and the drawing itself once that is gone */
  const into = (named: Named): string => named.at(parent.key) ?? root.key;
  const add = (shape: NewShape, look: Readonly<Record<string, string>>): void => {
    void run((now, named) => addedShape(now, shape, look, into(named)));
    choose?.(SELECT);
  };

  /* ---- what is under the pointer, and what is selected ---- */

  /* the element a place of the window shows: the one that the group worked in holds, and the innermost where deep */
  const hit = (event: { clientX: number; clientY: number }): { key: string; inside: boolean } | undefined => {
    const found = paper.current?.at(event.clientX, event.clientY) ?? [];
    const holds = (by: SvgNode): string | undefined =>
      found.find(key => document.byKey.get(key)?.parent === by) ?? undefined;
    const inside = holds(parent);
    if (inside !== undefined) {
      return { key: inside, inside: true };
    }
    const outside = holds(root);
    return outside === undefined ? undefined : { key: outside, inside: false };
  };
  const leaves = (): void => {
    enter('');
  };
  const placedOf = (node: SvgNode): Placed | undefined => {
    const found = paper.current?.placed(node.key);
    if (found) {
      return found;
    }
    const box = boxNow(document, node);
    return box && { box, matrix: IDENTITY };
  };
  const selectedBox = boxOf(
    nodes.flatMap(node => {
      const placed = placedOf(node);
      return placed ? [boxOnto(placed.matrix, placed.box)] : [];
    }),
  );
  /* a background, which covers all of the page, lies there as empty ground does: a frame is drawn from it, and it is
     moved only once a click selected it */
  const isGround = (node: SvgNode | undefined): boolean => {
    const box = node?.parent === root ? boxNow(document, node) : undefined;
    const slip = Math.max(view.width, view.height) / 200;
    return (
      !!box &&
      box.x <= view.x + slip &&
      box.y <= view.y + slip &&
      box.x + box.width >= view.x + view.width - slip &&
      box.y + box.height >= view.y + view.height - slip
    );
  };
  /* the background is selected once the press on it was a click; a frame drawn from it selects what is on it */
  const pickGround = (key: string, press: PointerEvent): void => {
    window.addEventListener(
      'pointerup',
      event => {
        if (still(event.clientX - press.clientX, event.clientY - press.clientY)) {
          pick(key);
        }
      },
      { once: true },
    );
  };
  const isInside = (box: Box | undefined, at: Point): boolean =>
    !!box && at.x >= box.x && at.y >= box.y && at.x <= box.x + box.width && at.y <= box.y + box.height;

  /* a drag of some elements, or a click on one */
  const moving = (event: PointerEvent, keys: readonly string[], clicked: () => void): void => {
    const holder = present(plane.current, 'plane.current');
    const z = zoom();
    let m: Matrix | null = null;
    take(event);
    follow(event, holder, {
      move: (dx, dy, now) => {
        if (locked || (!m && still(dx, dy))) {
          return;
        }
        /* with Shift held only across or only down */
        const [x, y] = now.shiftKey ? (Math.abs(dx) > Math.abs(dy) ? [dx, 0] : [0, dy]) : [dx, dy];
        m = moved(x / z / page.k, y / z / page.k);
        drag({ keys, m, within: false });
      },
      up: () => {
        held.ended();
        const by = m;
        if (!by) {
          drag(null);
          clicked();
          return;
        }
        swallowClick();
        void run((now, named) => transformed(now, each(named.all(keys), by)), pickedOf(keys)).finally(() => {
          drag(null);
        });
      },
      cancel: () => {
        drag(null);
      },
    });
  };
  const pressSelect = (event: PointerEvent): void => {
    const under = hit(event);
    const found = under && !ids.includes(under.key) && isGround(document.byKey.get(under.key)) ? undefined : under;
    if (under && !found && !addsToSelection(event)) {
      pickGround(under.key, event);
    }
    if (!found) {
      if (ids.length && !addsToSelection(event) && isInside(selectedBox, placeOf(event)) && nodes.every(isThin)) {
        moving(event, ids, () => {
          pick('');
        });
        return;
      }
      if (scope) {
        leaves();
      }
      return;
    }
    if (!found.inside) {
      leaves();
    }
    if (addsToSelection(event)) {
      take(event);
      pick(pickedOf(toggled(found.inside ? ids : [], found.key)));
      swallowClick();
      return;
    }
    const among = ids.includes(found.key);
    if (!among) {
      pick(found.key);
    }
    moving(event, among ? ids : [found.key], () => {
      if (ids.length !== 1 || !among) {
        pick(found.key);
      }
    });
  };
  /* what has no fill is taken hold of anywhere within its frame once it is selected */
  const isThin = (node: SvgNode): boolean =>
    isGroup(node) || node.local === 'text' || node.local === 'use' || valueOf(document, node, 'fill') === 'none';

  /* ---- drawing something new ---- */

  const slack = 1.5 / page.k;
  const pressDraw = (event: PointerEvent, to: string): void => {
    const holder = present(plane.current, 'plane.current');
    const from = placeOf(event);
    take(event);
    if (to === 'text') {
      follow(event, holder, {
        move: () => undefined,
        up: () => {
          type({ at: from, text: '' });
          choose?.(SELECT);
        },
      });
      return;
    }
    if (to === 'image') {
      follow(event, holder, {
        move: () => undefined,
        up: () => {
          addPicture(from);
          choose?.(SELECT);
        },
      });
      return;
    }
    const places: Point[] = [from];
    let went = false;
    const look = lookOf(to, view);
    follow(event, holder, {
      move: (dx, dy, now) => {
        if (!went && still(dx, dy)) {
          return;
        }
        went = true;
        if (to === 'freehand') {
          places.push(placeOf(now));
        } else {
          places[1] = placeOf(now);
        }
        const drawn = dragged(to, places, now.shiftKey, 0);
        draw(drawn ? { d: outline(drawn.shape) } : null);
      },
      up: now => {
        draw(null);
        const drawn = went ? dragged(to, places, now.shiftKey, slack) : undefined;
        if (drawn) {
          swallowClick();
          add(drawn.shape, { ...look, ...drawn.look });
          if (to === 'freehand') {
            /* a pencil goes on drawing */
            choose?.('freehand');
          }
        } else if (!went) {
          const put = shapeAt(to, from, view);
          add(put.shape, put.look);
        }
      },
      cancel: () => {
        draw(null);
      },
    });
  };
  /* a path is drawn place by place; a drag from a place curves it */
  const finish = (closes: boolean, all = anchors): void => {
    place([]);
    point(null);
    /* a double click puts two places on each other */
    const kept = all.filter((one, i) => {
      const next = all[i + 1];
      return !next || Math.hypot(next.at.x - one.at.x, next.at.y - one.at.y) > slack;
    });
    if (kept.length < 2) {
      return;
    }
    const look = lookOf('path', view);
    add({ what: 'path', segments: pathThrough(kept, closes) }, closes ? { ...look, fill: '#93c5fd' } : look);
  };
  const pressPath = (event: PointerEvent): void => {
    const holder = present(plane.current, 'plane.current');
    const at = placeOf(event);
    take(event);
    const [first] = anchors;
    if (first && anchors.length > 1 && Math.hypot(first.at.x - at.x, first.at.y - at.y) * page.k * zoom() < 9) {
      follow(event, holder, {
        move: () => undefined,
        up: () => {
          finish(true);
        },
      });
      return;
    }
    const before = anchors;
    let now: readonly Anchor[] = [...before, { at }];
    place(now);
    follow(event, holder, {
      move: (dx, dy, moves) => {
        if (still(dx, dy)) {
          return;
        }
        now = [...before, { at, pull: placeOf(moves) }];
        place(now);
      },
      up: () => undefined,
      cancel: () => {
        place(before);
      },
    });
  };
  /* a picture of a file of the person, put in the drawing itself, so that the drawing is one file */
  const addPicture = (at: Point): void => {
    const input = globalThis.document.createElement('input');
    input.type = 'file';
    input.accept = 'image/png,image/jpeg,image/gif,image/webp,image/avif,image/svg+xml';
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (file) {
        void pictureOf(file).then(
          ({ address, width, height }) => {
            /* no larger than half the drawing */
            const k = Math.min(1 / page.k, view.width / 2 / width, view.height / 2 / height);
            const n = (value: number): string => said(value, 3);
            const markup = `<image id="${newSvgId()}" x="${n(at.x - (width * k) / 2)}" y="${n(at.y - (height * k) / 2)}" width="${n(width * k)}" height="${n(height * k)}" href="${escaped(address)}"/>`;
            void run((now, named) => added(now, [markup], into(named)));
          },
          (error: unknown) => {
            host.problems.failed(item, saidOf(error));
          },
        );
      }
    });
    input.click();
  };
  asksPictureOf(item.id, at => {
    addPicture(at ? fromPlane(view, at) : middleOf(view));
  });

  /* ---- the points of a path ---- */

  const pathNode = only && (mode === POINTS || only.local === 'line') && !locked ? only : undefined;
  const written = pathNode && pathOf(pathNode);
  const segments = live && 'key' in live && pathNode?.key === live.key ? live.segments : written;
  const pathMatrix = pathNode ? matrixOf(document, pathNode) : IDENTITY;
  const points = segments ? pointsOf(segments) : [];
  const changePath = (operation: (segments: readonly Segment[]) => Segment[]): void => {
    if (pathNode) {
      const key = pathNode.key;
      void run((now, named) => {
        const at = named.one(key);
        const node = readOf(now).document.byKey.get(at);
        const path = node && pathOf(node);
        if (!path) {
          throw new Error('The path is no longer there.');
        }
        return setPath(now, at, operation(path));
      });
    }
  };
  const pressPoint =
    (one: PathPoint) =>
    (event: PointerEvent): void => {
      const back = inverse(pathMatrix);
      if (event.button || !pathNode || !written || !back) {
        return;
      }
      take(event);
      event.stopPropagation();
      focusHere();
      mark({ key: pathNode.key, segment: one.segment });
      const { key } = pathNode;
      let now: Segment[] | null = null;
      follow(event, event.currentTarget as HTMLElement, {
        move: (dx, dy, moves) => {
          if (!now && still(dx, dy, 2)) {
            return;
          }
          now = withPoint(written, one.segment, one.part, onto(back, placeOf(moves)));
          drag({ key, segments: now });
        },
        up: () => {
          const to = now;
          if (!to) {
            return;
          }
          swallowClick();
          void run((before, named) => setPath(before, named.one(key), to)).finally(() => {
            drag(null);
          });
        },
        cancel: () => {
          drag(null);
        },
      });
    };
  const takePoint = (segment: number): void => {
    mark(null);
    changePath(path => withoutPoint(path, segment));
  };
  /* a point more on the outline, in the segment that passes nearest to a place */
  const addPoint = (at: Point): void => {
    const back = inverse(pathMatrix);
    if (written && back) {
      const { segment, t } = nearest(written, onto(back, at));
      changePath(path => withPointAdded(path, segment, t));
    }
  };

  /* ---- the frame of what is selected ---- */

  const placed = only ? placedOf(only) : undefined;
  const single = only && placed && ownMatrix(document, only) ? placed : undefined;
  const shownFrame = single
    ? frameOf(single.box, single.matrix)
    : selectedBox && nodes.length
      ? frameOf(selectedBox, IDENTITY)
      : undefined;
  const corners = shownFrame?.map(toPage);
  const handles = !locked && corners && !pathNode && (live === null || 'keys' in live);
  const resized = single ? single.box : selectedBox;
  const pressHandle =
    (handle: Handle) =>
    (event: PointerEvent): void => {
      const back = single ? inverse(single.matrix) : IDENTITY;
      if (event.button || !resized || !back) {
        return;
      }
      take(event);
      event.stopPropagation();
      const within = !!single;
      /* a text and a picture keep their proportions, unless Shift says otherwise */
      const keeps = nodes.every(node => ['text', 'image', 'use'].includes(node.local));
      let m: Matrix | null = null;
      follow(event, event.currentTarget as HTMLElement, {
        move: (dx, dy, now) => {
          if (!m && still(dx, dy, 2)) {
            return;
          }
          m = resizing(resized, handle, onto(back, placeOf(now)), now.shiftKey !== keeps, now.altKey);
          drag({ keys: ids, m, within });
        },
        up: () => {
          const by = m;
          if (!by) {
            return;
          }
          swallowClick();
          void run((now, named) => transformed(now, each(named.all(ids), by), { within })).finally(() => {
            drag(null);
          });
        },
        cancel: () => {
          drag(null);
        },
      });
    };
  const pressTurn = (event: PointerEvent): void => {
    if (event.button || !resized) {
      return;
    }
    take(event);
    event.stopPropagation();
    const about = single ? onto(single.matrix, middleOf(single.box)) : middleOf(resized);
    const from = placeOf(event);
    const already = single ? angleOf(single.matrix) : 0;
    let m: Matrix | null = null;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (!m && still(dx, dy, 2)) {
          return;
        }
        m = turned(turning(about, from, placeOf(now), now.shiftKey, already), about);
        drag({ keys: ids, m, within: false });
      },
      up: () => {
        const by = m;
        if (!by) {
          return;
        }
        swallowClick();
        void run((now, named) => transformed(now, each(named.all(ids), by))).finally(() => {
          drag(null);
        });
      },
      cancel: () => {
        drag(null);
      },
    });
  };

  /* ---- the pointer on the page ---- */

  const press = (event: PointerEvent): void => {
    if (event.button || typing) {
      return;
    }
    if (mode === 'path') {
      pressPath(event);
    } else if (drawsNew(mode)) {
      pressDraw(event, mode);
    } else if (mode === POINTS && anchors.length === 0) {
      mark(null);
      pressSelect(event);
    } else {
      pressSelect(event);
    }
    if (locked) {
      return;
    }
    focusHere();
  };
  const typeIn = (node: SvgNode): void => {
    const box = boxNow(document, node);
    if (box && !locked) {
      type({ key: node.key, at: { x: box.x, y: box.y }, text: linesOf(node).join('\n') });
    }
  };
  const doubled = (event: MouseEvent): void => {
    if (mode === 'path') {
      finish(false);
      return;
    }
    if (drawsNew(mode)) {
      return;
    }
    const found = hit(event);
    const node = found && document.byKey.get(found.key);
    if (!node) {
      return;
    }
    if (mode === POINTS && pathNode?.key === node.key) {
      addPoint(placeOf(event));
    } else if (isGroup(node)) {
      /* into the group, with what was clicked in it selected */
      enter(node.key);
      const inside = paper.current
        ?.at(event.clientX, event.clientY)
        .find(key => document.byKey.get(key)?.parent === node);
      pick(inside ?? '');
    } else if (node.local === 'text') {
      typeIn(node);
    } else if (pathOf(node)) {
      choose?.(POINTS);
      pick(node.key);
    }
  };
  const pointed = (event: PointerEvent): void => {
    if (mode === 'path' && anchors.length) {
      point(placeOf(event));
    }
    if (shared) {
      together?.report({ pointer: onPage(event) });
    }
  };
  /* what was typed is written once its field is left; an empty text is taken away */
  const typed = (value: string): void => {
    const was = typing;
    type(null);
    if (!was || value === was.text) {
      return;
    }
    const { key, at } = was;
    if (key === undefined) {
      if (value.trim()) {
        const size = textSizeOf(view);
        /* its first line starts where was clicked */
        add({ what: 'text', at: { x: at.x, y: at.y + size * 0.35 }, text: value, size }, lookOf('text', view));
      }
      return;
    }
    void (value.trim()
      ? run((now, named) => setText(now, named.one(key), value))
      : run((now, named) => without(now, [named.one(key)]), ''));
  };

  /* ---- the commands ---- */

  /* the commands of the Edit menu, for what is selected as it is drawn now */
  host.shell.edits.takes(() => edits());
  const order =
    (to: Ordering): (() => void) =>
    () =>
      void run((now, named) => ordered(now, named.all(ids), to));
  function edits(): Edits {
    const selected = (does: () => void): (() => void) | string => no ?? (ids.length ? does : 'Nothing is selected');
    const copy = (): void => {
      host.shell.clipboard.set({ of: COPIED_OF, from: item.id, lines: [JSON.stringify(copied(text, ids))] });
    };
    const was = host.shell.clipboard.get(COPIED_OF);
    const step = Math.max(view.width, view.height) / 40;
    const all = parentKeys();
    return {
      cut: selected(() => {
        copy();
        void run((now, named) => without(now, named.all(ids)), '');
      }),
      copy: ids.length ? copy : 'Nothing is selected',
      paste:
        no ??
        (was?.lines[0]
          ? () => {
              const copy = JSON.parse(present(was.lines[0], 'was.lines[0]')) as CopiedSvg;
              const times = (was.into === item.id ? (was.times ?? 0) : 0) + (was.from === item.id ? 1 : 0);
              void run((now, named) => pasted(now, copy, { x: step * times, y: step * times }, into(named))).then(
                () => {
                  host.shell.clipboard.set({
                    ...was,
                    into: item.id,
                    times: (was.into === item.id ? (was.times ?? 0) : 0) + 1,
                  });
                },
              );
            }
          : 'Nothing was copied from a drawing'),
      duplicate: selected(() => void run((now, named) => duplicated(now, named.all(ids), { x: step, y: step }))),
      selectAll: all.length
        ? () => {
            choose?.(SELECT);
            pick(pickedOf(all));
          }
        : 'The drawing holds nothing',
      toFront: selected(order('front')),
      forward: selected(order('forward')),
      backward: selected(order('backward')),
      toBack: selected(order('back')),
      remove: selected(() => {
        if (marked && pathNode?.key === marked.key) {
          takePoint(marked.segment);
        } else {
          void run((now, named) => without(now, named.all(ids)), '');
        }
      }),
    };
  }
  function parentKeys(): string[] {
    return parent.children.filter(one => one.drawn).map(one => one.key);
  }
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  const flip = (across: boolean): void => {
    if (selectedBox) {
      const m = across ? scaled(-1, 1, middleOf(selectedBox)) : scaled(1, -1, middleOf(selectedBox));
      void run((now, named) => transformed(now, each(named.all(ids), m)));
    }
  };
  const turnBy = (degrees: number): void => {
    if (selectedBox) {
      const m = turned(degrees, middleOf(selectedBox));
      void run((now, named) => transformed(now, each(named.all(ids), m)));
    }
  };
  /* what can be done to what is selected, for its context menu and its keys */
  const actions = (): MenuEntry[] => {
    const same = nodes.every(node => node.parent === nodes[0]?.parent);
    const boxes = boxesOf(document, ids);
    const link = only && !only.key.startsWith('@') ? host.links.entry(item, only.key, no) : null;
    const shapes = nodes.length > 0 && nodes.every(node => isShape(node) && node.local !== 'path');
    return [
      ...(only && isGroup(only)
        ? [
            {
              label: 'Open Group',
              icon: 'unfold',
              shortcut: KEYS.open,
              action: () => {
                enter(only.key);
                pick('');
              },
            },
          ]
        : []),
      ...(only?.local === 'text'
        ? [
            {
              label: 'Edit Text',
              icon: 'text-label',
              shortcut: KEYS.rename,
              disabled: no,
              action: () => {
                typeIn(only);
              },
            },
          ]
        : []),
      ...(only && pathOf(only) && mode !== POINTS
        ? [
            {
              label: 'Edit Points',
              icon: 'line-angled',
              disabled: no,
              action: () => {
                choose?.(POINTS);
                pick(only.key);
              },
            },
          ]
        : []),
      ...(shapes
        ? [
            {
              label: 'Convert to Path',
              icon: 'line-curve',
              disabled: no,
              action: () => void run((now, named) => toPath(now, named.all(ids))),
            },
          ]
        : []),
      ...(link ? [link] : []),
      '-',
      ...host.shell.edits.entries(['cut', 'copy', 'paste', 'duplicate']),
      '-',
      ...(nodes.length > 1
        ? [
            {
              label: 'Group',
              icon: 'folder',
              disabled: no ?? (same ? null : 'Only elements that are in the same group are put together in a group.'),
              action: () => void run((now, named) => grouped(now, named.all(ids))),
            },
          ]
        : []),
      ...(only && ['g', 'a'].includes(only.local)
        ? [
            {
              label: 'Ungroup',
              icon: 'unfold',
              disabled: no,
              action: () => void run((now, named) => ungrouped(now, named.one(only.key))),
            },
          ]
        : []),
      {
        label: 'Align',
        icon: 'move',
        disabled: no,
        submenu: lineUps(boxes)
          .filter(one => nodes.length >= one.least)
          .map(one => ({ label: titled(one.label), action: () => void run(one.run) })),
      },
      {
        label: 'Flip and Turn',
        icon: 'polarity',
        disabled: no,
        submenu: [
          {
            label: 'Flip Left to Right',
            icon: 'polarity',
            action: () => {
              flip(true);
            },
          },
          {
            label: 'Flip Top to Bottom',
            icon: 'polarity',
            action: () => {
              flip(false);
            },
          },
          {
            label: 'Turn a Quarter Right',
            icon: 'redo',
            action: () => {
              turnBy(90);
            },
          },
          {
            label: 'Turn a Quarter Left',
            icon: 'undo',
            action: () => {
              turnBy(-90);
            },
          },
        ],
      },
      '-',
      ...host.shell.edits.entries(['toFront', 'forward', 'backward', 'toBack']),
      '-',
      ...host.shell.edits.entries(['remove']),
      ...offered(),
    ];
  };
  /* what can be done to a point of a path */
  const pointActions = (segment: number): MenuEntry[] => {
    const one = written?.[segment];
    return [
      ...(one && segment && one.type !== 'M'
        ? [
            {
              label: one.type === 'L' ? 'Curve to Here' : 'Straight Line to Here',
              icon: one.type === 'L' ? 'line-curve' : 'line-straight',
              disabled: no,
              action: () => {
                changePath(path => withCurve(path, segment, one.type === 'L'));
              },
            },
            {
              label: 'Add Point Before',
              icon: 'plus',
              disabled: no,
              action: () => {
                changePath(path => withPointAdded(path, segment));
              },
            },
          ]
        : []),
      {
        label: 'Delete Point',
        icon: 'trash',
        shortcut: KEYS.remove,
        disabled: no,
        action: () => {
          takePoint(segment);
        },
      },
    ];
  };
  const ground = ((): Ground => {
    const kept = host.shell.looked(GROUND);
    return GROUNDS.find(one => one === kept) ?? 'white';
  })();
  /* what can be done on the page beside what is on it */
  const everything = (at?: Point): MenuEntry[] => [
    ...(scope
      ? [
          {
            label: 'Leave Group',
            icon: 'up',
            action: () => {
              pick(scope);
              leaves();
            },
          },
          '-' as const,
        ]
      : []),
    ...host.shell.edits.entries(['paste', 'selectAll']),
    {
      label: 'Add Picture',
      icon: 'plus',
      disabled: no,
      action: () => {
        addPicture(at ?? middleOf(view));
      },
    },
    '-',
    {
      label: 'Fit Page to Drawing',
      icon: 'target',
      disabled: no ?? (topKeys(document).length ? null : 'There is nothing drawn to fit the page to.'),
      action: () => {
        const around = boxOf([...boxesOf(document, topKeys(document)).values()]);
        void run(now => fitted(now, around, Math.max(view.width, view.height) / 50));
      },
    },
    {
      label: 'Page Size',
      icon: 'edit',
      action: () => {
        pick(root.key);
      },
    },
    {
      label: 'Background',
      icon: 'palette',
      submenu: GROUNDS.map(one => ({
        label: titled(one),
        ...(one === ground ? { icon: 'check' } : {}),
        action: () => {
          host.shell.look(GROUND, one);
          host.shell.redraw();
        },
      })),
    },
    ...offered(),
  ];
  const menu = (event: MouseEvent): void => {
    if (anchors.length) {
      finish(false);
      return;
    }
    const pointAt = (event.target as Element).closest('[data-point]')?.getAttribute('data-point');
    if (pointAt) {
      const segment = Number(pointAt);
      if (pathNode) {
        mark({ key: pathNode.key, segment });
      }
      host.shell.menu(pointActions(segment), event.clientX, event.clientY);
      return;
    }
    const found = hit(event);
    const at = placeOf(event);
    if (!found && !isInside(selectedBox, at)) {
      host.shell.menu(everything(at), event.clientX, event.clientY);
      return;
    }
    if (found && !ids.includes(found.key)) {
      if (!found.inside) {
        leaves();
      }
      pick(found.key);
      /* the menu is of what is selected once it is drawn */
      requestAnimationFrame(() => {
        host.shell.menu(latest.current(), event.clientX, event.clientY);
      });
      return;
    }
    host.shell.menu(actions(), event.clientX, event.clientY);
  };
  latest.current = actions;

  const keys: KeyScope = {
    commands: () => (marked && pathNode ? pointActions(marked.segment) : ids.length ? actions() : []),
    keys: event => {
      if (typing) {
        return false;
      }
      if (anchors.length && (event.key === 'Enter' || event.key === 'Escape')) {
        if (event.key === 'Enter') {
          finish(false);
        } else {
          place([]);
        }
        return true;
      }
      const to = locked ? undefined : wayOfKey(event, [...WAYS, ...groups]);
      if (to) {
        choose?.(to);
        return true;
      }
      if (event.key === 'Escape') {
        if (mode !== SELECT) {
          choose?.(SELECT);
          return true;
        }
        if (!ids.length && scope) {
          pick(scope);
          leaves();
          return true;
        }
        if (ids.length && scope) {
          pick('');
          return true;
        }
        return selecting.key(event);
      }
      const arrow = !event.ctrlKey && !event.metaKey && !event.altKey && ARROWS[event.key];
      if (arrow && ids.length && !locked) {
        event.preventDefault();
        /* a pixel of the page, or ten */
        const far = (event.shiftKey ? 10 : 1) / Math.max(1, page.k);
        void run((now, named) => transformed(now, each(named.all(ids), moved(arrow[0] * far, arrow[1] * far))));
        return true;
      }
      return false;
    },
  };

  /* the box of what lies on the drawing, on the page: what a frame selects by, and what a link and another see */
  const pageBox = (key: string): Box | undefined => {
    const node = document.byKey.get(key);
    const box = node && boxNow(document, node);
    return box && { ...toPage(box), width: box.width * page.k, height: box.height * page.k };
  };
  const isBanded = (node: SvgNode | undefined): boolean => node?.parent === parent && !isGround(node);
  const boxes = [...new Set([...parentKeys(), ...ids])].slice(0, MOST_BOXES).flatMap(key => {
    const box = pageBox(key);
    return box ? [{ key, box, band: isBanded(document.byKey.get(key)) }] : [];
  });
  const path = segments
    ? {
        d: writeSegments(segments, 6),
        transform: writeTransform(times(toPageMatrix(view, page.k), pathMatrix), 8),
        points: points.map(one => ({
          ...one,
          place: toPage(onto(pathMatrix, one.at)),
          from: one.of ? toPage(onto(pathMatrix, one.of)) : undefined,
          marked: marked?.key === pathNode?.key && marked?.segment === one.segment,
        })),
      }
    : undefined;
  const drawing = anchors.length
    ? writeSegments(pathThrough(pointer ? [...anchors, { at: pointer }] : anchors, false), 6)
    : sketch?.d;
  const typedNode = typing?.key === undefined ? undefined : document.byKey.get(typing.key);
  const letters = typedNode ? (lengthOf(valueOf(document, typedNode, 'font-size')) ?? 16) : textSizeOf(view);
  const inner = typedNode ? matrixOf(document, typedNode) : IDENTITY;

  return {
    stop: 2 as const,
    page,
    ground,
    plane,
    paper: sheet,
    empty: !topKeys(document).length,
    boxes,
    corners,
    handles: handles && resized ? pageHandles(single ?? { box: resized, matrix: IDENTITY }, toPage) : [],
    turn: handles ? turnHandle(corners, 26) : undefined,
    path,
    drawing:
      drawing === undefined ? undefined : { d: drawing, transform: writeTransform(toPageMatrix(view, page.k), 8) },
    starts: anchors.length > 1 && anchors[0] ? toPage(anchors[0].at) : undefined,
    typing: typing && {
      text: typing.text,
      place:
        typing.key === undefined
          ? { ...toPage(typing.at), y: toPage(typing.at).y - letters * page.k * 0.6 }
          : toPage(typing.at),
      size: letters * page.k * Math.sqrt(Math.abs(inner.a * inner.d - inner.b * inner.c)),
    },
    group: inScope && isGroup(inScope) ? { name: nameOf(inScope), box: pageBox(inScope.key) } : undefined,
    dragging: live !== null,
    cursor: mode === SELECT || mode === POINTS ? undefined : 'crosshair',
    selecting,
    band: (elements: readonly string[], adds: boolean) => {
      held.ended();
      pick(pickedOf(adds ? joined(ids, elements) : elements));
    },
    unpick: () => {
      pick('');
    },
    canBand: !locked && !drawsNew(mode),
    shared,
    others: shared?.others ?? [],
    held,
    keys,
    menu,
    press,
    pressHandle,
    pressTurn,
    pressPoint,
    takePoint,
    doubled,
    typed,
    leave: () => {
      pick(scope);
      leaves();
    },
    stopTyping: () => {
      type(null);
    },
    pointed,
    away: () => {
      if (shared) {
        together?.report({ pointer: null });
      }
    },
    looked: () => {
      if (shared) {
        requestAnimationFrame(() => {
          const surface = plane.current?.closest<HTMLElement>('.surf');
          const at = surface && sightOf(surface);
          if (at) {
            together?.report({ view: at });
          }
        });
      }
    },
    /* a page that moves its surface itself follows no one */
    unfollow: (event: PointerEvent) => {
      if (shared?.following && !(event.target as Element).closest('.co-row')) {
        together?.follow(null);
      }
    },
    follow: (id: string | null) => together?.follow(id),
    pageBox,
  };
}
