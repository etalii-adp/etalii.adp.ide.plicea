/* What the page of a report keeps: how it reads and draws the file, what is selected, dragged and typed. */
import { type Dispatch, type StateUpdater, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { type Mode, type Scene, readOf, sceneOf } from '../scene';
import {
  type Live,
  type ReportShown,
  type Together,
  modeName,
  modeOf,
  movedLive,
  showsNoScene,
  usePictures,
} from '../opened';
import { followItems, movedKey } from '../follow';
import {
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
import type { ReportBox } from '../properties';
import type { Box, Placed, Report } from '../../format/report';
import type { Files, ReportFormat } from '../../format/format';
import { useFiles } from '../files';
import { drawnScene } from './report-shared';
import type { RefObject } from 'preact';

/** What the other parts of the page take from here. */
export interface ReportState {
  readonly doc: { readonly text: string } | null;
  readonly host: ToolHost;
  readonly scene: Scene | undefined;
  readonly report: Report;
  readonly failure: string | undefined;
  readonly locked: boolean;
  readonly way: string | undefined;
  readonly selecting: Selecting;
  readonly plane: RefObject<HTMLDivElement | null>;
  readonly chosen: RefObject<string>;
  readonly drag: (value: Live | null) => void;
  readonly held: HeldSelect;
  readonly format: ReportFormat;
  readonly mode: Mode;
  readonly pick: (element: string) => void;
  readonly choose: ((way: string) => void) | undefined;
  readonly item: Item;
  readonly typing: { key: string; text: string; box: Box } | null;
  readonly tell: Dispatch<StateUpdater<{ text: string; x: number; y: number } | null>>;
  readonly type: (value: { key: string; text: string; box: Box } | null) => void;
  readonly shared: Presence | null;
  readonly together: Together | undefined;
  readonly live: Live | null;
  readonly tip: { text: string; x: number; y: number } | null;
  readonly text: string;
  readonly groups: readonly ToolboxGroup[];
  readonly latest: RefObject<() => MenuEntry[]>;
  readonly looks: (to: Mode) => void;
  readonly marks: readonly Placed[];
  readonly pictureFor: (source: string | undefined) => string | undefined;
  readonly picked: string;
}

/** What the page of a report keeps: how it reads and draws the file, what is selected, dragged and typed. */
export function useReportState(shown: ReportShown): ReportState {
  const { host, item, doc, picked, pick, locked, change, way, choose, together, groups, format } = shown;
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
  const [mode, setMode] = useState<Mode>(() => modeOf(host, item.id));
  const following = { doc, follow: useMemo(() => followItems(format), [format]), first: null };
  const [live, drag] = useFollowed<ReportBox, Live | null>(following, movedLive);
  const [typing, type] = useFollowed<ReportBox, { key: string; text: string; box: Box } | null>(following, movedKey);
  const [tip, tell] = useState<{ text: string; x: number; y: number } | null>(null);
  const latest = useRef<() => MenuEntry[]>(() => []);
  const chosen = useRef('');
  chosen.current = picked;
  const looks = (to: Mode): void => {
    host.shell.look(modeName(item.id), to === 'preview' ? null : to);
    setMode(to);
  };
  const held = useHeldSelect(() => ({
    way: way ?? SELECT,
    locked,
    busy: live !== null,
    choose: to => choose?.(to),
  }));
  const selecting = selectingOf({ picked, pick, change, locked }, () => undefined, { held });
  const text = doc?.text ?? '';
  const report = readOf(format, text);
  const files: Files = useFiles(host, item, report.fault ? [] : format.files(report));
  const { scene, failure } = drawnScene(() => (doc && !report.fault ? sceneOf(format, text, mode, files) : undefined));
  const pictureFor = usePictures(shown, [...new Set(scene?.marks.flatMap(one => one.source ?? []) ?? [])]);
  const findings = [
    ...report.findings,
    ...(report.fault ? [report.fault] : []),
    ...(scene?.problems ?? []).map(one => ({
      severity: 'error' as const,
      message: `${report.items.get(one.item)?.name ?? one.item}: ${one.message}`,
      line: report.items.get(one.item)?.line ?? 1,
      item: one.item,
    })),
    ...(failure === undefined ? [] : [{ severity: 'error' as const, message: failure, line: 1, item: undefined }]),
  ];
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(({ severity, message, line, item: of }) => ({
        severity,
        message: `${message} (line ${line})`,
        ...(of === undefined
          ? {}
          : {
              select: () => {
                pick(of);
              },
            }),
      })),
    );
  });
  useEffect(
    () => () => {
      host.problems.report(item, []);
      showsNoScene(item.id);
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
  useLayoutEffect(() => {
    drag(null);
  }, [way, item.id, mode]);
  const marks = useMemo(() => scene?.marks ?? [], [scene]);
  return {
    doc,
    host,
    scene,
    report,
    failure,
    locked,
    way,
    selecting,
    plane,
    chosen,
    drag,
    held,
    format,
    mode,
    pick,
    choose,
    item,
    typing,
    tell,
    type,
    shared,
    together,
    live,
    tip,
    text,
    groups,
    latest,
    looks,
    marks,
    pictureFor,
    picked,
  };
}
