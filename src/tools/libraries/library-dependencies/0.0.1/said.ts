/* What the agent is told of how a program is composed: how it can be put together, what goes wrong, and each class with
   what it takes and what answers for it, in words a model reads well. */
import { cardsOf, composed, holds, rowOf, type Card, type Composition, type Pick } from './composition';
import { examined, problemSaid } from './composition/examined';
import { shown } from './arranging/layout';
import type { Analysis } from './analysis';
import type { DependenciesLanguage } from './language';

/* how many classes are told of at most */
const LISTED = 150;

const listed = (title: string, lines: readonly string[]): string =>
  lines.length ? `\n${title}:\n${lines.map(line => `- ${line}`).join('\n')}` : '';

function cardSaid(
  card: Card,
  one: Composition,
  cards: ReadonlyMap<string, Card>,
  language: DependenciesLanguage,
): string {
  const life = card.life ? `, ${language.lives[card.life].toLowerCase()}` : '';
  const caps = card.caps.map(cap => cap.label + (cap.key === undefined ? '' : ` (key "${cap.key}")`));
  const takes = card.takes.flatMap((take, row) => {
    const state = one.rows.get(rowOf(card.id, row));
    if (state === undefined || state === 'value') {
      return [];
    }
    const to = one.links
      .filter(link => link.from === card.id && link.row === row)
      .map(link => cards.get(link.to)?.label);
    const answer = to.length
      ? to.join(' and ')
      : { missing: 'nothing is registered', given: 'the framework', unread: 'not known', answered: '' }[state];
    return [`${take.name}: ${shown(take.type, take.many)} by ${take.by ?? 'constructor'} = ${answer}`];
  });
  const place = card.type?.file ? ` [${card.type.file}:${card.type.line ?? 1}]` : '';
  return `${card.label}${life}${caps.length ? `, answers for ${caps.join(', ')}` : ''}${place}${takes.length ? `; takes ${takes.join('; ')}` : ''}`;
}

/** The choices as they were asked for, by the ids and values of the switches; throws where there is no such one. */
export function pickOf(analysis: Analysis, choices: ReadonlyArray<{ switch: string; value: string }>): Pick {
  const pick: Record<string, string> = {};
  const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
  for (const { switch: name, value } of choices) {
    const one = analysis.switches.find(each => same(each.label, name) || each.id === name);
    if (!one) {
      throw new Error(
        `The program has no switch called ${name}. ${analysis.switches.length ? `It has ${analysis.switches.map(each => each.label).join(', ')}.` : 'It has none.'}`,
      );
    }
    const chosen = one.values.find(each => same(each.label, value) || each.id === value);
    if (!chosen) {
      throw new Error(`${one.label} is never ${value}: it is one of ${one.values.map(each => each.label).join(', ')}.`);
    }
    pick[one.id] = chosen.id;
  }
  return pick;
}

/** What the agent is told of a program, of what a choice of its switches leaves, or of what has a name. */
export function analysisSaid(
  analysis: Analysis,
  language: DependenciesLanguage,
  choices: ReadonlyArray<{ switch: string; value: string }> = [],
  about?: string,
): string {
  const cards = cardsOf(analysis);
  if (!cards.size) {
    return `No ${language.name} program is put together here: nothing is registered, and no class is made with others.`;
  }
  const pick = pickOf(analysis, choices);
  const compositions = examined(analysis, cards, language.lives);
  const one = composed(analysis, cards, pick);
  const name = about?.toLowerCase();
  const asked = [...one.used]
    .flatMap(id => cards.get(id) ?? [])
    .filter(
      card =>
        !name ||
        card.label.toLowerCase().includes(name) ||
        card.caps.some(cap => cap.label.toLowerCase().includes(name)),
    );
  const idle = [...cards.values()].filter(
    card => !one.used.has(card.id) && card.registrations.some(each => holds(each.when, pick)),
  );
  return [
    `${cards.size} ${language.type.many.toLowerCase()} are registered or made, in ${compositions.all.length} ${compositions.all.length === 1 ? 'composition' : 'compositions'}.`,
    listed(
      'Switches the program chooses with',
      analysis.switches.map(
        each =>
          `${each.label}: ${each.values.map(value => value.label).join(' or ')}${each.code ? ` (${each.code})` : ''}`,
      ),
    ),
    listed(
      'Problems',
      compositions.problems.map(problem => `${problem.severity}: ${problemSaid(problem, analysis, compositions)}`),
    ),
    listed(
      choices.length ? 'Used with these choices' : 'Used',
      asked.slice(0, LISTED).map(card => cardSaid(card, one, cards, language)),
    ),
    asked.length > LISTED ? `\n${asked.length - LISTED} more are used: ask about one by its name.` : '',
    name
      ? ''
      : listed(
          'Registered and never used',
          idle.slice(0, LISTED).map(card => card.label),
        ),
  ].join('');
}
