/* What the page of the dependencies of a program keeps: the analysis it read and what is looked at. */
import { type Dispatch, type StateUpdater, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { type DependenciesDocument, readAgain, readDependencies } from '../../kept';
import { type Made, type OwnDocument, useOwnDocument } from './own-document';
import type { OwnChange } from './own-notes';
import type { Item, PropSheet, ToolHost } from '../../../../../../core/client/portal/tool/kit';
import { type DependenciesView, LOOK, type Look, type Showing, keptBeside, showingOf } from '../program-sheet';
import { type Card, type Pick, cardsOf, composed, compositionsOf } from '../../composition';
import { type Compositions, examined } from '../../composition/examined';
import { laidOut } from '../../arranging/layout/laid-out';
import type { Analysis } from '../../analysis';
import type { DependenciesLanguage } from '../../language';
import type { RefObject } from 'preact';
import type { Laid } from '../../arranging/layout';

/* what was read of the program: all of it, or nothing yet */
type Read =
  | { readonly analysis: DependenciesDocument; readonly cards: Map<string, Card>; readonly compositions: Compositions }
  | { readonly analysis?: undefined; readonly cards?: undefined; readonly compositions?: undefined };

/** What the other parts of the page take from here. */
export interface DependenciesState {
  readonly read: Read;
  readonly at: { owner: Item; name: string; folder: string };
  readonly showing: Showing | undefined;
  readonly pick: Pick;
  readonly change: (to: Partial<Look>) => void;
  readonly setSelected: Dispatch<StateUpdater<string | undefined>>;
  readonly sheet: RefObject<PropSheet | null>;
  readonly selected: string | undefined;
  readonly document: DependenciesDocument | undefined;
  readonly laid: Laid | undefined;
  readonly look: Look;
  readonly only: Readonly<Record<string, string>> | undefined;
  /* changes the document to what is made of it, and answers whether it was saved */
  readonly save: OwnDocument['save'];
  /* changes a copy of the document, saves it, and selects what is given */
  readonly edit: OwnChange<DependenciesDocument>;
  readonly locked: string | null;
  readonly refresh: () => Promise<void>;
  readonly legend: boolean;
  readonly setLegend: Dispatch<StateUpdater<boolean>>;
  readonly latest: RefObject<DependenciesView | undefined>;
  readonly reading: boolean;
  readonly kept: DependenciesDocument | undefined;
  readonly refused: string | undefined;
  readonly plane: RefObject<HTMLDivElement | null>;
}

/* what it is handed */
interface DependenciesStateGiven {
  readonly language: DependenciesLanguage;
  readonly item: Item;
  readonly host: ToolHost;
}

/** What the page of the dependencies of a program keeps: the analysis it read and what is looked at. */
export function useDependenciesState({ language, item, host }: DependenciesStateGiven): DependenciesState {
  const [, tick] = useState(0);
  const [reading, setReading] = useState(false);
  const [refused, refuse] = useState<string>();
  const [selected, setSelected] = useState<string>();
  const [legend, setLegend] = useState(false);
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
  const locked = host.hierarchy.lockedWhy(item);
  const { kept, document, known, save } = useOwnDocument({ language, item, host, at, locked });
  const read = useMemo((): Read => {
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
  const { analysis, cards, compositions } = read;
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
  const edit: OwnChange<DependenciesDocument> = async (by, pick) => {
    if (!document) {
      return;
    }
    const saved = await save(doc => {
      const to = structuredClone(doc);
      by(to);
      return to;
    });
    if (saved && pick !== undefined) {
      const next = typeof pick === 'function' ? pick() : pick;
      setSelected(next === '' ? undefined : next);
    }
  };
  const refresh = async (): Promise<void> => {
    if (reading) {
      return;
    }
    asked.current = true;
    setReading(true);
    refuse(undefined);
    try {
      const read = await host.service.call<Analysis>(item, 'analyse', {}, language.tool);
      const day = new Date().toISOString().slice(0, 10);
      const made: Made = was => readAgain(was, language.id, read, day, one => new Set(cardsOf(one).keys()));
      const was = document ?? readDependencies('').document;
      if (made(was) !== was) {
        await save(made);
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
    if (known && !document && !asked.current && (!kept?.language || kept.language === language.id)) {
      void refresh();
    }
  }, [known, kept, document]);
  return {
    read,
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
  };
}
