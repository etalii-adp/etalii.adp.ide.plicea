/* What the canvas of an SVG drawing does: drawing, choosing, moving, sizing and typing. */
import { type DrawnSvgDrawing, type SvgShown, pageHandles, toPageMatrix, topKeys } from './opened';
import { IDENTITY, writeTransform } from '../format/matrix';
import { SELECT, joined, middleOf as sightOf, pickedOf } from '../../../../../core/client/portal/tool/kit';
import { isGroup, nameOf } from '../format/read';
import { POINTS, drawsNew } from './toolbox';
import { turnHandle } from './operations';
import { useSvgState } from './use-svg-drawing/svg-state';
import { makeSvgSurface } from './use-svg-drawing/svg-surface';
import { makeSvgDrawing } from './use-svg-drawing/svg-drawing';
import { makeSvgShaping } from './use-svg-drawing/svg-shaping';
import { makeSvgActions } from './use-svg-drawing/svg-actions';
import { makeSvgKeys } from './use-svg-drawing/svg-keys';

/** What SvgDrawing shows and what its events do, worked out before it is drawn. */
export function useSvgDrawing(shown: SvgShown): DrawnSvgDrawing {
  const svgState = useSvgState(shown);
  const {
    doc,
    read,
    host,
    document,
    findings,
    plane,
    scope,
    selecting,
    locked,
    pick,
    held,
    type,
    anchors,
    live,
    typing,
    shared,
    together,
    sheet,
  } = svgState;
  if (!doc || !read) {
    host.shell.edits.takes(() => ({}));
    return { stop: 0 as const };
  }
  if (!document?.root || document.fault || !read.tree) {
    host.shell.edits.takes(() => ({}));
    return { stop: 1 as const, fault: findings[0]?.message ?? '' };
  }
  const svgSurface = makeSvgSurface({ document, root: document.root }, svgState);
  const { view, page, mode, toPage, ids, leaves, inScope } = svgSurface;
  const svgDrawing = makeSvgDrawing(svgState, svgSurface);
  const svgShaping = makeSvgShaping({ document }, svgSurface, svgState, svgDrawing);
  const {
    takePoint,
    corners,
    handles,
    resized,
    single,
    press,
    pressHandle,
    pressTurn,
    pressPoint,
    doubled,
    typed,
    pointed,
  } = svgShaping;
  const svgActions = makeSvgActions({ document }, svgState, svgSurface, svgShaping);
  const { ground } = svgActions;
  const { boxes, path, drawing, letters, inner, pageBox, keys, menu } = makeSvgKeys(
    { document },
    svgState,
    svgSurface,
    svgActions,
    svgDrawing,
    svgShaping,
  );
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
    turn: handles && corners ? turnHandle(corners, 26) : undefined,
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
