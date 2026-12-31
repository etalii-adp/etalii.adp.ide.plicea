/* How a hype cycle graph is shared by a collaboration (spec 102): each trend, each trigger and each influence an object
   of its own. An influence names what it leads from and to by what those are known by, and by their places again in the
   document, so that a trend that one takes away while another draws an influence leaves those of the others. */
import type { DocumentPart, Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { form as file } from '../../disk/disk';
import type { HypeGraphDocument, HypeGraphInfluence, HypeGraphTrend, HypeGraphTrigger } from '../../document';
import { nonEmpty, nth } from '../../../../../../core/platform/present';
import { sharedWithNotes } from '../../../../../../core/platform/service/notes/collaborate';

/* what each thing of a list is known by: the second of a name is told from the first */
function keysOf(list: ReadonlyArray<{ id?: string; name: string }>): string[] {
  const seen = new Map<string, number>();
  return list.map(one => {
    const key = nonEmpty(one.id) ?? one.name;
    const times = (seen.get(key) ?? 0) + 1;
    seen.set(key, times);
    return times === 1 ? key : `${key}#${times}`;
  });
}
const named = (list: unknown): boolean =>
  Array.isArray(list) && list.every(one => typeof (one as { name?: unknown } | null)?.name === 'string');
const isDocument = (value: unknown): value is HypeGraphDocument => {
  const { trends, triggers, influences } = (value ?? {}) as Partial<HypeGraphDocument>;
  return named(trends) && named(triggers) && Array.isArray(influences);
};

/* an influence, by what its ends are known by */
interface Shown {
  trend?: string;
  trigger?: string;
  to: string;
}
function partsOf(doc: HypeGraphDocument): DocumentPart[] {
  const [trends, triggers] = [keysOf(doc.trends), keysOf(doc.triggers)];
  return [
    ...doc.trends.map((value, at) => ({ list: 'trends', key: nth(trends, at), value })),
    ...doc.triggers.map((value, at) => ({ list: 'triggers', key: nth(triggers, at), value })),
    ...doc.influences.map(({ trend, trigger, to }) => {
      const value: Shown = {
        ...(trend === undefined ? {} : { trend: trends[trend] }),
        ...(trigger === undefined ? {} : { trigger: triggers[trigger] }),
        to: nth(trends, to),
      };
      return { list: 'influences', key: JSON.stringify(value), value };
    }),
  ];
}
function docOf(parts: readonly DocumentPart[]): HypeGraphDocument {
  const trends = parts.filter(part => part.list === 'trends');
  const triggers = parts.filter(part => part.list === 'triggers');
  const placeOf = (list: readonly DocumentPart[], key: string): number => list.findIndex(part => part.key === key);
  return {
    trends: trends.map(part => part.value as HypeGraphTrend),
    triggers: triggers.map(part => part.value as HypeGraphTrigger),
    influences: parts.flatMap((part): HypeGraphInfluence[] => {
      if (part.list !== 'influences') {
        return [];
      }
      const { trend, trigger, to } = part.value as Shown;
      const influence: HypeGraphInfluence = {
        ...(trend === undefined ? {} : { trend: placeOf(trends, trend) }),
        ...(trigger === undefined ? {} : { trigger: placeOf(triggers, trigger) }),
        to: placeOf(trends, to),
      };
      return Object.values(influence).includes(-1) ? [] : [influence];
    }),
  };
}

export const form: Sharing = sharedWithNotes(kit =>
  kit.partsForm<HypeGraphDocument>({
    kind: 'gartner-hype-cycle-graph',
    fileKind: 'adp/gartner-hype-cycle-graph@0.0.1',
    called: 'Hype cycle graph',
    isDocument,
    empty: file.empty,
    partsOf,
    docOf,
    text: file.text,
  }),
);
