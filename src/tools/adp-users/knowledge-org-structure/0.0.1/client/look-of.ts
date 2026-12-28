/* How a unit and a line of an organization structure look. */
import type { KindName } from '../../../../../core/platform/shapes';
import type { DeepReadonly } from '../../../../../core/client/portal/tool/kit';
import type { OrgDocument, UnitKind, UnitSort } from '../document';
import { SORTS, TYPES, colourOf, subtitleOf, typeOf } from '../format/operations';

/* the colour, icon and words of a unit as it is drawn */
export const lookOf = (
  unit: DeepReadonly<OrgDocument>['units'][number],
): {
  type: UnitKind;
  sort: UnitSort;
  icon: string;
  colour: string;
  symbol: { kind: KindName; icon: string; colour: string };
  label: string;
  subtitle: string;
} => {
  const type = typeOf(unit.type);
  return {
    type,
    sort: TYPES[type].sort,
    icon: TYPES[type].icon,
    colour: colourOf(type),
    /* the icon as an item's is drawn, in the colour of its sort */
    symbol: { kind: 'knowledge-org-structure', icon: TYPES[type].icon, colour: SORTS[TYPES[type].sort].colour },
    label: TYPES[type].label,
    subtitle: subtitleOf(unit),
  };
};
/* the colour of a line, by its type */
export const lineColour = (type: string): string =>
  type === 'member' ? 'var(--purple)' : type === 'works-with' ? 'var(--teal)' : 'var(--muted)';
