/* What the canvas of the dependencies of a program does. */
import {
  type Item,
  type MenuEntry,
  type PropSheet,
  type ToolHost,
  drag,
} from '../../../../../core/client/portal/tool/kit';
import type { DependenciesLanguage } from '../language';
import {
  type DependenciesView,
  LOOK,
  type Look,
  joined,
  keptBeside,
  levelsOf,
  pickSaid,
  programSheet,
  showingOf,
  soon,
} from './program-sheet';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { type DependenciesDocument, type Level, readAgain, readDependencies, writeDependencies } from '../kept';
import { type Pick, cardsOf, composed, compositionsOf } from '../composition';
import { examined, problemSaid } from '../composition/examined';
import { laidOut } from '../arranging/layout/laid-out';
import type { Analysis } from '../analysis';
import { cardSheet } from './card-sheet';
import { placedIn } from '../arranging/layout/order';
import { nth } from '../../../../../core/platform/present';

/** The view of the dependencies of an item, for as long as it shows. */
export function useDependencies({
  item,
  host,
  language,
}: {
  item: Item;
  host: ToolHost;
  language: DependenciesLanguage;
}): DependenciesView {
  const [, tick] = useState(0);
  const [reading, setReading] = useState(false);
  const [refused, refuse] = useState<string>();
  const [selected, setSelected] = useState<string>();
  const [legend, setLegend] = useState(false);
  /* what was just read or moved and is on its way to the file, shown meanwhile, and all there is where nothing of this
     project can be changed */
  const [ahead, setAhead] = useState<DependenciesDocument>();
  const plane = useRef<HTMLDivElement | null>(null);
  const sheet = useRef<PropSheet | null>(null);
  const asked = useRef(false);
  const latest = useRef<DependenciesView | undefined>(undefined);

  const name = `dependencies:${language.id}:${item.id}`;
  const look: Look = { ...LOOK, ...(host.shell.looked(name) as Partial<Look> | undefined) };
  const change = (to: Partial<Look>): void => {
    host.shell.look(name, { ...look, ...to });
    tick(n => n + 1);
  };

  /* at once, as what was asked for may be there before an effect runs */
  useLayoutEffect(
    () =>
      host.hierarchy.onArrive(() => {
        tick(n => n + 1);
      }),
    [item.id],
  );
  const at = keptBeside(host, item);
  const file = host.hierarchy.file(at.owner, at.name, true);
  const there = file && !file.notText ? file : undefined;
  const text = there?.text;
  const kept = useMemo(() => (text === undefined ? undefined : readDependencies(text).document), [text]);
  /* a file of another language's diagram is none of this one's: both are kept under the one name */
  const own = kept && (!kept.language || kept.language === language.id) ? kept : undefined;
  const document = ahead ?? (own?.read ? own : undefined);
  const { analysis, cards, compositions } = useMemo(() => {
    if (!document) {
      return {};
    }
    const found = cardsOf(document);
    return {
      analysis: document,
      cards: found,
      compositions: examined(document, found, language.lives),
    };
  }, [document]);
  /* a choice of a switch the program no longer has counts for nothing */
  const pick: Pick = Object.fromEntries(
    Object.entries(look.pick).filter(([id, value]) =>
      analysis?.switches.some(one => one.id === id && one.values.some(each => each.id === value)),
    ),
  );
  const picked = JSON.stringify(pick);
  /* the choice whose cards alone show, where a person leaves out what is not used and there is any: they lie closer
     together then, so what is moved among them is kept apart from the picture with everything */
  const only = useMemo(() => {
    if (look.idle || !analysis) {
      return undefined;
    }
    const used = new Set(
      compositionsOf(analysis.switches, pick).flatMap(one => [...composed(analysis, cards, one).used]),
    );
    return [...cards.keys()].every(id => used.has(id)) ? undefined : pick;
  }, [analysis, look.idle, picked]);
  const laid = useMemo(
    () => (document ? laidOut(document, look.level, document.places, only) : undefined),
    [document, look.level, only],
  );
  const showing = useMemo(
    () => (analysis && laid ? showingOf(analysis, cards, compositions, laid, pick) : undefined),
    [analysis, laid, picked],
  );

  const locked = host.hierarchy.lockedWhy(item);
  const save = async (to: DependenciesDocument): Promise<void> => {
    setAhead(to);
    if (locked) {
      return;
    }
    try {
      const written = writeDependencies(to);
      if (there) {
        await host.hierarchy.saveFile(at.owner, at.name, written, there.version);
      } else {
        await host.hierarchy.addFile(item, at.name, new TextEncoder().encode(written));
      }
    } catch (error) {
      host.hierarchy.refused(error);
    }
  };
  /* the file has what was ahead of it, or is another by now: it is what shows again */
  useEffect(() => {
    if (!locked) {
      setAhead(undefined);
    }
  }, [text]);

  const refresh = async (): Promise<void> => {
    if (reading) {
      return;
    }
    asked.current = true;
    setReading(true);
    refuse(undefined);
    try {
      const read = await host.service.call<Analysis>(item, 'analyse', {}, language.tool);
      const was = document ?? readDependencies('').document;
      const now = readAgain(
        was,
        language.id,
        read,
        new Date().toISOString().slice(0, 10),
        one => new Set(cardsOf(one).keys()),
      );
      if (now !== was) {
        await save(now);
      }
    } catch (error) {
      const words = (error instanceof Error ? error.message : String(error)).replace(/\.?$/, '.');
      if (document) {
        host.problems.failed(item, `The dependencies could not be read again: ${words}`);
      } else {
        refuse(words);
      }
    } finally {
      setReading(false);
    }
  };
  /* the first time there is nothing to show yet, so it is read at once */
  useEffect(() => {
    if (file && !document && !asked.current && (!kept?.language || kept.language === language.id)) {
      void refresh();
    }
  }, [file, document]);

  /* what is worth knowing and no fault shows in the Problems while the diagram does; the faults are found by the
     checks of the service (checks.ts) */
  useEffect(
    () =>
      soon(() => {
        host.problems.report(
          item,
          analysis
            ? compositions.problems.flatMap(one => {
                const { card } = one;
                return one.severity === 'info'
                  ? [
                      {
                        severity: one.severity,
                        message: problemSaid(one, analysis, compositions),
                        ...(card
                          ? {
                              select: () => {
                                select(card);
                              },
                            }
                          : {}),
                      },
                    ]
                  : [];
              })
            : [],
          language.tool,
        );
      }),
    [analysis],
  );
  useEffect(
    () => () => {
      host.problems.report(item, [], language.tool);
    },
    [],
  );

  const openAt = (path: string | undefined, line: number | undefined): void => {
    if (path) {
      void host.shell.openText(joined(at.folder, path), { line: Math.max(1, line ?? 1) });
    }
  };
  const open = (id: string): void => {
    const type = cards?.get(id)?.type;
    openAt(type?.file, type?.line);
  };

  /* the Properties: of the card that is selected, or else of the program */
  const sheetNow = (id: string | undefined): PropSheet | null => {
    if (!analysis || !showing) {
      return null;
    }
    const card = id === undefined ? undefined : cards.get(id);
    return card
      ? cardSheet(card, { analysis, cards, compositions, showing, language, pick, openAt })
      : programSheet({
          item,
          analysis,
          compositions,
          language,
          pick,
          choose: to => {
            change({ pick: to });
          },
        });
  };
  const select = (id: string | undefined): void => {
    setSelected(id);
  };
  useEffect(
    () =>
      soon(() => {
        host.properties.uninspect(sheet.current);
        sheet.current = sheetNow(selected);
        if (sheet.current) {
          /* nobody clicked for the sheet of the program itself, so it opens no window */
          host.properties.inspect(sheet.current, () => (sheet.current = sheetNow(selected)), selected !== undefined);
        }
      }),
    [selected, showing],
  );
  useEffect(
    () => () => {
      host.properties.uninspect(sheet.current);
    },
    [],
  );

  const startOn =
    (unit: string) =>
    (event: PointerEvent): void => {
      if (!document || !laid) {
        return;
      }
      const spot = laid.frames.find(one => one.id === unit) ?? laid.cards.get(unit);
      drag(event, (dx, dy) => {
        if (spot) {
          const places = document.places.filter(one => one.card !== unit || !placedIn(one, look.level, only));
          const to = {
            level: look.level,
            card: unit,
            x: Math.round(spot.x + dx),
            y: Math.round(spot.y + dy),
            ...(only ? { used: only } : {}),
          };
          void save({ ...document, places: [...places, to] });
        }
      });
    };
  const movedHere = document?.places.some(one => placedIn(one, look.level, only));

  const levels: ReadonlyArray<[Level, string]> = levelsOf(language);
  const menu = (event: MouseEvent): void => {
    const id = (event.target as Element).closest('[data-card]')?.getAttribute('data-card') ?? undefined;
    const card = id === undefined ? undefined : cards?.get(id);
    if (card) {
      select(card.id);
    }
    const entries: MenuEntry[] = [
      !!card?.type?.file && {
        label: `Open ${card.label}`,
        icon: 'code',
        action: () => {
          open(card.id);
        },
      },
      !!card?.registrations[0]?.file && {
        label: 'Open Registration',
        icon: 'code',
        action: () => {
          openAt(nth(card.registrations, 0).file, nth(card.registrations, 0).line);
        },
      },
      card && '-',
      {
        label: 'Refresh',
        icon: 'reload',
        action: () => void refresh(),
      },
      movedHere &&
        document && {
          label: 'Arrange Automatically',
          icon: 'flow',
          action: () =>
            void save({ ...document, places: document.places.filter(one => !placedIn(one, look.level, only)) }),
        },
      '-',
      ...levels.map(([level, label]) => ({
        label,
        checked: look.level === level,
        action: () => {
          change({ level });
        },
      })),
      '-',
      {
        label: 'Legend',
        checked: legend,
        action: () => {
          setLegend(!legend);
        },
      },
    ];
    host.shell.menu(entries, event.clientX, event.clientY);
  };

  const count = [...(showing?.used ?? [])].length;
  const view: DependenciesView = {
    language,
    item,
    level: look.level,
    look: change,
    analysis,
    laid,
    showing,
    pick,
    idle: look.idle,
    chosen: analysis ? pickSaid(analysis, pick) : '',
    raise: (button, what) => {
      const was = button.classList.contains('open');
      host.shell.closePopup();
      if (!was) {
        const { left, bottom } = button.getBoundingClientRect();
        host.shell.popup(() => what(() => latest.current ?? view), left, bottom + 3);
        button.classList.add('open');
      }
    },
    optional:
      !!analysis?.switches.length || (!!cards && !!showing && [...cards.keys()].some(id => !showing.used.has(id))),
    reading,
    refresh: () => void refresh(),
    says: document
      ? cards?.size
        ? undefined
        : `No ${language.name} program is put together here: nothing is registered for injection, and no ${language.type.one.toLowerCase()} is made with others. Add the tool to the folder or the file where the program begins.`
      : kept?.language && kept.language !== language.id
        ? 'The diagram of another language is kept for this item. Remove that tool, or add this one to the folder below that holds its own source.'
        : reading
          ? `Reading the ${language.name} source.`
          : refused,
    note: analysis
      ? `${count} of ${cards.size} ${(cards.size === 1 ? language.type.one : language.type.many).toLowerCase()} used, read on ${analysis === document ? document.read : ''}`
      : '',
    selected,
    select,
    open,
    startOn,
    menu,
    legend,
    setLegend,
    plane,
    keys: {
      keys: event => {
        if (event.key === 'Escape' && selected !== undefined) {
          select(undefined);
          return true;
        }
        return false;
      },
    },
  };
  latest.current = view;
  return view;
}
