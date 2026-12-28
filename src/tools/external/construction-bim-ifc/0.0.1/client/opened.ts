/* What the page of a BIM model does (the template that draws it is opened.tsx): it reads the file, keeps what is
   selected, which storey shows and in which views, and makes every change through the edits of the model
   (../format/edits/edits.ts), the same ones the agent makes. */
import type { VNode } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  clamp,
  follow,
  idsOf,
  pickedOf,
  SELECT,
  toggled,
  toolBy,
  wayOfKey,
  type KeyScope,
  type MenuEntry,
  type Presence,
  type Shown,
  type Tool,
} from '../../../../../core/client/portal/tool/kit';
import { asText } from '../../../../../core/platform/texts/as-text';
import { emptyModel } from '../document';
import { elementIn, elementsOf, storeysOf } from '../format/elements';
import { modelOf } from '../format/file';
import type { Model } from '../format/model';
import { menuOf } from './menu';
import { addEntry, kindIn, showingOf } from './operations';
import { sectionsOf, sectionWith, type Row, type Section } from './outline';
import { type PlanProps, endOf } from './plan/plan';
import { severalSheet, sheetOf } from './properties';
import type { RoomProps } from './room';
import { OFFERS, WAYS } from './toolbox.tsx';
import { change, changedText, removeKeys, why, type Box, type Working } from './working';

export type BimShown = Shown<Box>;
/** What of a model shows: its plan, its 3D view, or both beside each other. */
export type Views = 'plan' | 'both' | 'room';
const VIEWS: readonly Views[] = ['plan', 'both', 'room'];
/* what stands for the elements that are on no storey among the storeys */
const NO_STOREY = '';

export interface BimLooks {
  /* why nothing is drawn, where that is so */
  readonly unreadable: string | undefined;
  readonly sections: readonly Section[];
  readonly section: Section | undefined;
  readonly choose: (id: string) => void;
  readonly ids: readonly string[];
  readonly rows: { current: HTMLDivElement | null };
  readonly rowPressed: (row: Row, event: MouseEvent) => void;
  readonly rowMenu: (row: Row, event: MouseEvent) => void;
  readonly storeys: ReadonlyArray<{ readonly id: string; readonly name: string }>;
  readonly storey: string | undefined;
  readonly goTo: (storey: string) => void;
  readonly views: Views;
  readonly show: (views: Views) => void;
  readonly alone: boolean;
  readonly setAlone: (alone: boolean) => void;
  readonly look: () => void;
  readonly plan: PlanProps;
  readonly room: RoomProps;
  readonly keys: KeyScope;
  readonly summary: string;
  readonly shared: Presence | null;
  readonly follow: (id: string | null) => void;
  readonly others: ReadonlyMap<string, ReadonlyArray<{ name: string; colour: string }>>;
  readonly wide: number;
  readonly resize: (event: PointerEvent) => void;
}
const lookName = (id: string, what: string): string => `bim-${what}:${id}`;
const summaryOf = (model: Model): string => {
  const [elements, storeys] = [elementsOf(model).length, storeysOf(model).length];
  return `${model.schema.name}, ${storeys} ${storeys === 1 ? 'storey' : 'storeys'}, ${elements} ${elements === 1 ? 'element' : 'elements'}`;
};

/** What the page of a BIM model holds and does. */
export function useBim(props: BimShown): BimLooks {
  const { host, item, doc, locked } = props;
  const text = doc?.text ?? '';
  const model = useMemo(() => modelOf(text), [text]);
  const sections = useMemo(() => sectionsOf(model), [model]);
  const ids = useMemo(() => idsOf(props.picked), [props.picked]);
  const [, tick] = useState(0);
  const kept = (what: string): unknown => host.shell.looked(lookName(item.id, what));
  const [chosen, setChosen] = useState(() => asText(kept('tab')));
  const [wide, setWide] = useState(() => Number(kept('wide')) || 290);
  const [views, setViews] = useState<Views>(() => VIEWS.find(one => one === kept('views')) ?? 'both');
  const [alone, setAlone] = useState(() => kept('alone') === true);
  const [on, setOn] = useState<string | undefined>(() => showingOf(item.id).storey);
  const frame = useRef<((keys: readonly string[]) => void) | undefined>(undefined);
  const rows = useRef<HTMLDivElement | null>(null);
  const looks = useRef<readonly string[] | undefined>(undefined);

  /* ---- the storey that shows ---- */

  const known = useMemo(() => storeysOf(model), [model]);
  const loose = useMemo(
    () => elementsOf(model).some(one => one.storey === undefined || !known.some(other => other.id === one.storey)),
    [model, known],
  );
  const storeys = [
    ...known.map(one => ({ id: one.id, name: one.name || 'Storey' })),
    ...(loose && known.length ? [{ id: NO_STOREY, name: 'On no storey' }] : []),
  ];
  /* a file without storeys shows all it has */
  const fullest = known.find(one => elementsOf(model).some(other => other.storey === one.id)) ?? known[0];
  const storey = storeys.some(one => one.id === on) ? on : fullest?.id;

  /* what is selected shows: its storey, and the tab its row is in */
  useEffect(() => {
    const [first] = ids;
    if (first === undefined) {
      return;
    }
    const element = elementIn(model, first);
    const place = element ? (element.storey ?? NO_STOREY) : known.some(one => one.id === first) ? first : undefined;
    if (place !== undefined && place !== storey && !ids.some(id => elementIn(model, id)?.storey === storey)) {
      setOn(place);
    }
    const tab = sectionWith(sections, first);
    if (tab && !sections.find(one => one.id === chosen)?.rows.some(row => row.key === first)) {
      setChosen(tab.id);
    }
  }, [props.picked, text]);
  useEffect(() => {
    const [first] = ids;
    if (first !== undefined) {
      rows.current?.querySelector(`[data-key="${CSS.escape(first)}"]`)?.scrollIntoView({ block: 'nearest' });
    }
  }, [props.picked, chosen]);

  /* ---- collaboration ---- */

  useEffect(() => {
    host.collaboration.report(item, { selection: ids });
  }, [host, item, ids]);
  useEffect(
    () =>
      host.collaboration.watch(item, () => {
        tick(count => count + 1);
      }),
    [host, item],
  );
  const shared = host.collaboration.presence(item);
  const others = new Map<string, Array<{ name: string; colour: string }>>();
  for (const who of shared?.others ?? []) {
    for (const key of who.selection) {
      others.set(key, [...(others.get(key) ?? []), { name: who.name, colour: who.colour }]);
    }
  }

  /* ---- what is done ---- */

  const working: Working = { host, item, change: props.change, locked };
  const show = (to: Views): void => {
    setViews(to);
    host.shell.look(lookName(item.id, 'views'), to);
  };
  const look = (keys: readonly string[]): void => {
    if (frame.current) {
      frame.current(keys);
    } else {
      /* the 3D view is not there yet: it looks once it is */
      looks.current = keys;
      show('both');
    }
  };
  const all = (): string[] =>
    elementsOf(model)
      .filter(one => storey === undefined || (one.storey ?? NO_STOREY) === storey)
      .map(one => one.id);
  const entries = (keys: readonly string[]): MenuEntry[] => {
    const offer = host.collaboration.offer(item);
    return [
      ...menuOf({
        text,
        keys,
        working,
        look: () => {
          look(keys);
        },
        pickAll: () => {
          props.pick(pickedOf(all()));
        },
      }),
      ...(offer ? (['-', offer] satisfies MenuEntry[]) : []),
    ];
  };
  const openMenu = (key: string, x: number, y: number): void => {
    const keys = key && !ids.includes(key) ? [key] : key ? ids : [];
    if (key && !ids.includes(key)) {
      props.pick(key);
    }
    host.shell.menu(entries(keys), x, y);
  };
  const way = props.way ?? SELECT;
  /* what is drawn is drawn on the plan */
  useEffect(() => {
    if (kindIn(way) && views === 'room') {
      show('both');
    }
  }, [way]);
  const nudge = (dx: number, dy: number): boolean => {
    const elements = ids.filter(id => elementIn(model, id));
    if (!elements.length || locked) {
      return false;
    }
    change(working, edit => {
      edit.move(elements, dx, dy);
      return undefined;
    });
    return true;
  };

  const problem = model.entities.size ? undefined : (model.faults[0]?.message ?? 'It holds no model');
  return {
    unreadable: text.trim() ? problem : undefined,
    sections,
    section: sections.find(one => one.id === chosen) ?? sections[0],
    choose: id => {
      setChosen(id);
      host.shell.look(lookName(item.id, 'tab'), id);
    },
    ids,
    rows,
    rowPressed: (row, event) => {
      if (!row.heads) {
        props.pick(event.ctrlKey || event.metaKey || event.shiftKey ? pickedOf(toggled(ids, row.key)) : row.key);
      }
    },
    rowMenu: (row, event) => {
      event.preventDefault();
      openMenu(row.key, event.clientX, event.clientY);
    },
    storeys,
    storey,
    goTo: setOn,
    views,
    show,
    alone,
    setAlone: to => {
      setAlone(to);
      host.shell.look(lookName(item.id, 'alone'), to);
    },
    look: () => {
      look(ids.filter(id => elementIn(model, id)));
    },
    plan: { shown: props, model, ids, storey, shared, menu: openMenu },
    room: {
      shown: props,
      model,
      ids,
      only: alone ? storey : undefined,
      mode: way === 'move' || way === 'turn' ? way : 'select',
      menu: openMenu,
      frames: to => {
        frame.current = to;
        if (to && looks.current) {
          to(looks.current);
          looks.current = undefined;
        }
      },
    },
    keys: {
      commands: () => entries(ids),
      keys: event => {
        if (event.key === 'Escape') {
          if (endOf(item.id)?.()) {
            return true;
          }
          if (way !== SELECT) {
            props.choose?.(SELECT);
            return true;
          }
          if (ids.length) {
            props.pick('');
            return true;
          }
          return false;
        }
        if (event.ctrlKey || event.metaKey || event.altKey) {
          return false;
        }
        if (event.key === 'f' || event.key === 'F') {
          look(ids.filter(id => elementIn(model, id)));
          return true;
        }
        const step = event.shiftKey ? 1 : 0.1;
        switch (event.key) {
          case 'ArrowLeft':
            return nudge(-step, 0);
          case 'ArrowRight':
            return nudge(step, 0);
          case 'ArrowUp':
            return nudge(0, step);
          case 'ArrowDown':
            return nudge(0, -step);
          default: {
            const to = locked ? undefined : wayOfKey(event, [...WAYS, ...OFFERS]);
            if (to === undefined) {
              return false;
            }
            props.choose?.(to);
            return true;
          }
        }
      },
    },
    summary: summaryOf(model),
    shared,
    follow: id => {
      host.collaboration.follow(item, id);
    },
    others,
    wide,
    resize: event => {
      const from = wide;
      let next = from;
      follow(event, event.currentTarget as HTMLElement, {
        move: dx => {
          next = clamp(Math.round(from + dx), 150, 520);
          setWide(next);
        },
        up: () => {
          host.shell.look(lookName(item.id, 'wide'), next);
        },
      });
    },
  };
}
/** The tool, drawn with the template (opened.tsx), which hands it in. */
export const bimWith = (View: (shown: BimShown) => VNode): Tool =>
  toolBy(host =>
    host.shell.editor<Box>({
      text: true,
      View,
      empty: () => ({ text: emptyModel('Building') }),
      onto: 'the building',
      ways: WAYS,
      offers: OFFERS,
      search: 'Search what a building is made of',
      add: (box, adding) => addEntry(host, box, adding),
      selection: {
        all: box => elementsOf(modelOf(box.text)).map(one => one.id),
        remove: (box, elements) => {
          const item = host.shell.document();
          try {
            box.text = changedText({ host, item }, box.text, edit => {
              removeKeys(edit, elements);
              return undefined;
            }).text;
          } catch (error) {
            host.problems.failed(item, why(error));
          }
        },
        several: severalSheet,
      },
      sheet: (box, key, sheets) => sheetOf(box, key, sheets),
    }),
  );
