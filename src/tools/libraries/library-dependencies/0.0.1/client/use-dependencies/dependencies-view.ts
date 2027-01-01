/* What the page of the dependencies of a program shows, and what a person does on it. */
import { useEffect, useLayoutEffect } from 'preact/hooks';
import { type DependenciesView as Shown, joined, levelsOf, pickSaid, programSheet, soon } from '../program-sheet';
import { problemSaid } from '../../composition/examined';
import {
  type Item,
  type MenuEntry,
  type PropSheet,
  type ToolHost,
  drag,
} from '../../../../../../core/client/portal/tool/kit';
import { cardSheet } from '../card-sheet';
import { placedIn } from '../../arranging/layout/order';
import { FREE_NOTES, type Level } from '../../kept';
import { nth } from '../../../../../../core/platform/present';
import type { DependenciesLanguage } from '../../language';
import { useOwnNotes } from './own-notes';
import type { DependenciesState } from './dependencies-state';

/** What the other parts of the page take from here. */
export interface DependenciesView {
  readonly view: Shown;
}

/* what it is handed */
interface DependenciesViewGiven {
  readonly host: ToolHost;
  readonly item: Item;
  readonly language: DependenciesLanguage;
}

/** What the page of the dependencies of a program shows, and what a person does on it. */
export function useDependenciesView(
  { host, item, language }: DependenciesViewGiven,
  {
    read: { analysis, cards, compositions },
    at,
    showing,
    pick,
    change,
    setSelected,
    sheet,
    selected,
    document,
    laid,
    look,
    only,
    save,
    edit,
    locked,
    refresh,
    legend,
    setLegend,
    latest,
    reading,
    kept,
    refused,
    plane,
  }: DependenciesState,
): DependenciesView {
  const surface = `dependencies:${item.id}`;
  const own = useOwnNotes({
    item,
    host,
    doc: document,
    notes: FREE_NOTES,
    surface,
    selected,
    pick: element => {
      setSelected(element || undefined);
    },
    change: edit,
    locked,
  });
  useLayoutEffect(own.offer);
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
    const note = id === undefined ? null : own.sheet(id);
    if (note) {
      return note;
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
          const to = {
            level: look.level,
            card: unit,
            x: Math.round(spot.x + dx),
            y: Math.round(spot.y + dy),
            ...(only ? { used: only } : {}),
          };
          void save(doc => ({
            ...doc,
            places: [...doc.places.filter(one => one.card !== unit || !placedIn(one, look.level, only)), to],
          }));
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
            void save(doc => ({ ...doc, places: doc.places.filter(one => !placedIn(one, look.level, only)) })),
        },
      ...(card ? [] : own.held.entries()),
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
  const view: Shown = {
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
    surface,
    held: own.held,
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
  return { view };
}
