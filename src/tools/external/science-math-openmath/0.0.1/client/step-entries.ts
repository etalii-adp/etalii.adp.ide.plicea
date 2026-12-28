/* What the menu of a step of an OpenMath sheet offers beside what every sheet does: a part of its formula made a
   definition of its own, a definition put back, and the copies of it as Popcorn, OpenMath, its JSON, Content MathML and
   LaTeX. */
import type { StepMenu } from '../../../../libraries/library-math/0.0.1/client/public';
import {
  type Item,
  type Om,
  type Sheet,
  linearOf,
  omXml,
  pathOfKey,
  rowAt,
} from '../../../../libraries/library-math/0.0.1/public';
import type { MenuEntry } from '../../../../../core/client/portal/tool/kit';
import { madeDefinition, putBack, termOfItems } from '../format/edit';
import { contentMathml, omJsonText } from '../format/export';
import { popcornOf } from '../format/popcorn-of';
import { stepMeaning } from '../format/sheet';
import { notationsNow } from './shared';

/* the item of the step that is selected alone */
function itemSelected({ ids, itemOf, step }: StepMenu): Item | undefined {
  const part = ids.length === 1 ? itemOf(ids[0]) : undefined;
  return part && rowAt(step.formula, pathOfKey(part.path))?.[part.at];
}

/* the next free name of a definition: u, v, w … */
function definitionName(sheet: Sheet): string {
  const used = new Set(
    sheet.cards.flatMap(card => card.steps.map(step => stepMeaning(step, notationsNow()).om.id ?? '')),
  );
  return 'uvwpqrsgh'.split('').find(letter => !used.has(letter)) ?? `d${used.size}`;
}

/* the name a step defines, where it is a definition that can be put back */
const definedBy = (om: Om): string | undefined =>
  om.kind === 'OMA' && om.head.kind === 'OMS' && om.head.name === 'assignment' ? om.id : undefined;

/* the texts a step is copied as, each with what is said once it is */
function copies({ copy, step }: StepMenu, om: Om): MenuEntry[] {
  const popcorn = popcornOf(om);
  const latex = linearOf(step.formula);
  const texts: ReadonlyArray<readonly [label: string, icon: string, text: () => string, said: string]> = [
    ...(popcorn ? [['Popcorn', 'text-label', () => popcorn, popcorn] as const] : []),
    ['OpenMath', 'code', () => omXml(om), 'the OpenMath'],
    ['OpenMath JSON', 'code', () => omJsonText(om), 'the OpenMath JSON'],
    ['Content MathML', 'code', () => contentMathml(om), 'the Content MathML'],
    ['LaTeX', 'sigma', () => latex, latex],
  ];
  return texts.map(([label, icon, text, said]) => ({
    label,
    icon,
    action: () => {
      copy(text(), said);
    },
  }));
}

/** The entries of the menu of a step that are OpenMath's own. */
export function stepEntries(menu: StepMenu): MenuEntry[] {
  const { no, run, step } = menu;
  const { om } = stepMeaning(step, notationsNow());
  const item = itemSelected(menu);
  const term = item && termOfItems(step, [item], notationsNow());
  const defined = definedBy(om);
  const entries: MenuEntry[] = [];
  if (term?.length) {
    entries.push({
      label: 'Make Definition',
      icon: 'book',
      disabled: no,
      action: () =>
        void run(
          now => madeDefinition(now, step.id, term.join('.'), definitionName(now), notationsNow()).sheet,
          step.id,
        ),
    });
  }
  if (defined) {
    entries.push({
      label: 'Put Definition Back',
      icon: 'unfold',
      disabled: no,
      action: () => void run(now => putBack(now, defined, notationsNow()), ''),
    });
  }
  return [...entries, '-', { label: 'Copy as', icon: 'copy', submenu: copies(menu, om) }];
}
