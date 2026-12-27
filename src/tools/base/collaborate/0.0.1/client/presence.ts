/* What a tool asks of a collaboration at the host (spec 102, contracts/tool-contract.md): the entry "Collaborate" of
   the context menu of a shared kind's canvas, what the others are doing in the document, what this page is doing, and
   whom it follows. What a tool is drawing meanwhile travels in the tool's own words, which the page does not read. */
import type { Participant } from '../../../../ide/ide-collaboration/0.0.1/client/public';
import type { Doing as Reported } from '../../../../ide/ide-collaboration/0.0.1/client/public';
import type {
  Collaborator,
  Doing,
  HostCollaborate,
  PageFollowing,
  Presence,
} from '../../../../../core/client/common/tool/kit';
import type { Item } from '../../../../../core/client/common/tool/kit';
import { isShared } from './session';
import { ScopeHosting } from './scope-hosting';
import type { Hostings } from './hostings';

/* how often what this page does is sent, at most: a pointer moves smoothly at that rate (FR-014, research R6) */
const REPORT_MS = 33;

/* a participant as a tool draws it, with what it is doing */
export function collaborator(one: Participant, doing: Reported | undefined, me: string): Collaborator {
  return {
    id: one.id,
    name: one.name,
    figure: one.avatar.figure,
    colour: one.avatar.colour,
    me: one.id === me,
    away: one.state === 'away',
    looks: one.access === 'look',
    ...(doing?.pointer ? { pointer: doing.pointer } : {}),
    selection: doing?.selection ?? [],
    ...(doing?.live ? { live: doing.live } : {}),
    ...(doing?.view ? { view: doing.view } : {}),
    ...(doing?.follows ? { follows: doing.follows } : {}),
  };
}

/* what a tool reports, as the protocol sends it */
export function reported(what: Doing): Reported {
  const doing: Reported = {};
  if (what.pointer !== undefined) {
    doing.pointer = what.pointer && { x: what.pointer.x, y: what.pointer.y };
  }
  if (what.selection !== undefined) {
    doing.selection = [...what.selection];
  }
  if (what.view !== undefined) {
    doing.view = { ...what.view };
  }
  if (what.live !== undefined) {
    doing.live = what.live;
  }
  return doing;
}

/* the HostCollaborate of a page that hosts collaborations; panel opens the panel of a document's collaboration */
export function collaborateOf(hostings: Hostings, panel: (item: Item) => void): HostCollaborate {
  /* what was reported and is not sent yet, by document, and whether it is on its way */
  const pending = new Map<string, Reported>();
  const flush = (id: string): void => {
    const doing = pending.get(id);
    pending.delete(id);
    const hosting = hostings.of(id);
    /* in a hierarchy that is shared, what this page does is in the document it shows */
    if (doing && hosting) {
      hosting.collaboration.hostDoing(hosting instanceof ScopeHosting ? { ...doing, doc: id } : doing);
    }
  };
  return {
    offer: item =>
      isShared(item.kind)
        ? {
            label: hostings.of(item) ? 'Collaborating' : 'Collaborate',
            icon: 'people',
            action: () => {
              panel(item);
            },
          }
        : null,
    presence: (item): Presence | null => {
      const hosting = hostings.of(item);
      if (!hosting) {
        return null;
      }
      const { collaboration } = hosting;
      const doings = collaboration.doings();
      /* in a hierarchy that is shared, only what the others do in this document shows on it */
      const scoped = hosting instanceof ScopeHosting;
      const all = collaboration
        .roster()
        .map(one =>
          collaborator(
            one,
            !scoped || doings.get(one.id)?.doc === item.id ? doings.get(one.id) : undefined,
            collaboration.id,
          ),
        );
      const me = all.find(one => one.me);
      if (!me) {
        return null;
      }
      const followed = hosting.following ? all.find(one => one.id === hosting.following && !one.me) : undefined;
      return {
        me,
        others: all.filter(one => !one.me),
        looks: false,
        ...(followed ? { following: { id: followed.id, ...(followed.view ? { view: followed.view } : {}) } } : {}),
      };
    },
    report: (item, what) => {
      if (!hostings.of(item)) {
        return;
      }
      const had = pending.get(item.id);
      pending.set(item.id, { ...had, ...reported(what) });
      if (!had) {
        setTimeout(() => {
          flush(item.id);
        }, REPORT_MS);
      }
    },
    follow: (item, id) => {
      const hosting = hostings.of(item);
      if (!hosting || hosting.following === id) {
        return;
      }
      hosting.following = id;
      hosting.collaboration.hostDoing(
        hosting instanceof ScopeHosting ? { follows: id, doc: item.id } : { follows: id },
      );
      /* a page that follows one who looks at another document goes there */
      hostings.tell(item.id);
    },
    watch: (item, changed) => hostings.watch(item, changed),
  };
}

/* who looks where in the hierarchies a page shares, and where a page that follows another is led */
export function followingOf(hostings: Hostings): PageFollowing {
  /* where the others look, as last answered */
  let kept: KeptPlaces | undefined;
  return {
    places: () => {
      const by = new Map<string, Collaborator[]>();
      for (const hosting of hostings.scoped()) {
        const { collaboration } = hosting;
        const doings = collaboration.doings();
        for (const one of collaboration.roster()) {
          const doc = doings.get(one.id)?.doc;
          if (one.id === collaboration.id || !doc || !hosting.covers(doc)) {
            continue;
          }
          by.set(doc, [...(by.get(doc) ?? []), collaborator(one, doings.get(one.id), collaboration.id)]);
        }
      }
      kept = keptPlaces(kept, by);
      return kept.places;
    },
    leads: item => {
      const hosting = hostings.of(item);
      if (!(hosting instanceof ScopeHosting) || !hosting.following) {
        return undefined;
      }
      const doc = hosting.collaboration.doings().get(hosting.following)?.doc;
      return doc && doc !== item.id && hosting.covers(doc) ? doc : undefined;
    },
    watchAll: changed => hostings.watchAll(changed),
  };
}

/* the others by the document each looks at, as last answered: the same map while nobody moved, so that the Explorer
   is drawn again only when someone did */
type Places = ReadonlyMap<string, readonly Collaborator[]>;
export interface KeptPlaces {
  key: string;
  places: Places;
}
const placeKey = (places: Places): string =>
  JSON.stringify(
    [...places].map(([doc, all]) => [doc, all.map(one => [one.id, one.name, one.figure, one.colour, one.away])]),
  );
/* The places where the others look, kept as they were where nothing of them changed, so that nothing is drawn again. */
export function keptPlaces(before: KeptPlaces | undefined, now: Places): KeptPlaces {
  const key = placeKey(now);
  return before?.key === key ? before : { key, places: now };
}
