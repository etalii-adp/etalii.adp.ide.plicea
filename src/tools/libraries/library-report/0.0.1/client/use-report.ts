/* An open report: what is chosen, its views, its changes and the gestures on its pages. */
import { type DrawnReport, HANDLES, K, type ReportShown, handlePoint } from './opened';
import { SELECT, joined, middleOf as sightOf, pickedOf } from '../../../../../core/client/portal/tool/kit';
import { REPORT, SECTION } from './properties';
import { useReportState } from './use-report/report-state';
import { makeReportSurface } from './use-report/report-surface';
import { makeReportShaping } from './use-report/report-shaping';
import { makeReportActions } from './use-report/report-actions';

/** What the report shows and what its events do, worked out before it is drawn: nothing while the document is on its
    way, and only what is wrong where the file cannot be read. */
export function useReport(shown: ReportShown): { stop: 0 } | { stop: 1; fault: string } | DrawnReport {
  const reportState = useReportState(shown);
  const {
    doc,
    host,
    scene,
    report,
    failure,
    locked,
    selecting,
    plane,
    held,
    mode,
    pick,
    typing,
    tell,
    type,
    shared,
    together,
    live,
    tip,
    looks,
    marks,
    pictureFor,
    picked,
  } = reportState;
  if (!doc) {
    host.shell.edits.takes(() => ({}));
    return { stop: 0 };
  }
  if (!scene) {
    host.shell.edits.takes(() => ({}));
    return { stop: 1, fault: report.fault?.message ?? failure ?? '' };
  }
  const reportSurface = makeReportSurface({ scene }, shown, reportState);
  const { only, going, ids, spots, press } = reportSurface;
  const reportShaping = makeReportShaping(reportSurface, reportState);
  const { pressEdge, typed, pressHandle, doubled, pointed } = reportShaping;
  const { shift, isMoving, larger, frame, box, canResize, keys, menu } = makeReportActions(
    reportState,
    reportSurface,
    reportShaping,
  );
  return {
    stop: 2,
    mode,
    looks,
    scene,
    marks,
    pictureFor,
    plane,
    width: scene.width * K,
    height: scene.height * K,
    shift: shift && { x: shift.dx * K, y: shift.dy * K },
    isMoving,
    guides: (shift?.guides ?? []).map(one => ({
      ...(one.x === undefined ? {} : { x: one.x * K }),
      ...(one.y === undefined ? {} : { y: one.y * K }),
    })),
    boxes: spots
      .filter(one => report.items.get(one.key)?.within === undefined)
      .map((one, i) => ({ id: `${one.key}.${i}`, key: one.key, box: larger(one.box) })),
    frames: ids.flatMap(frame).slice(0, 400),
    box: box && larger(box),
    handles:
      canResize && only && box
        ? HANDLES.filter(
            handle =>
              (only.box.height >= 1 || handle === 'e' || handle === 'w') &&
              (only.box.width >= 1 || handle === 'n' || handle === 's'),
          ).map(handle => {
            const at = handlePoint(larger(box), handle);
            return { handle, ...at };
          })
        : [],
    drawing: live?.does === 'draws' ? larger(live.box) : undefined,
    edge: live?.does === 'section' ? live : undefined,
    pressEdge,
    pickSection: section => {
      pick(SECTION + section);
    },
    pickedSection: picked.startsWith(SECTION) ? picked.slice(SECTION.length) : undefined,
    pageSetup: () => {
      pick(REPORT);
    },
    typing: typing && { ...typing, box: larger(typing.box), size: Math.max(11, 10 * K) },
    typed,
    stopTyping: () => {
      type(null);
    },
    tip,
    empty: report.items.size === 0,
    dragging: live !== null,
    cursor: going === SELECT ? undefined : 'crosshair',
    canBand: !locked && going === SELECT,
    band: (elements, adds) => {
      held.ended();
      const found = [...new Set(elements)];
      pick(pickedOf(adds ? joined(ids, found) : found));
    },
    unpick: () => {
      pick('');
    },
    selecting,
    shared,
    others: shared?.others ?? [],
    boxFor: key => frame(key)[0],
    held,
    keys,
    menu,
    press,
    pressHandle,
    doubled,
    pointed,
    away: () => {
      tell(null);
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
    unfollow: event => {
      if (shared?.following && !(event.target as Element).closest('.co-row')) {
        together?.follow(null);
      }
    },
    follow: id => {
      together?.follow(id);
    },
  };
}
