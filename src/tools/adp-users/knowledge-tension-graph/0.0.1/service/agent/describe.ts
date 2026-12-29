/* What the agent is told of a tension graph, and how it names what is in it. */
import type { TensionCertainty, TensionDocument, TensionWish } from '../../document';
import { CERTAINTIES, LEAST, MOST, MOST_ROOM, STRENGTHS } from '../../disk/values';
import { type Judged, followersOf, judged, settled } from '../../format/tension';
import { partyNamed, settingsOf, valueNamed } from '../../format/operations';
import { findingsOf } from '../../format/findings';
import { namedIn, numberArg, textArg } from '../../../../../../core/platform/service/agent-kit';
import { nth } from '../../../../../../core/platform/present';

export type Doc = TensionDocument;
export type Args = Readonly<Record<string, unknown>>;

/* the place of a value and of a party, by its id or its name */
export const valueAt = (doc: Doc, named: string): number =>
  namedIn(
    doc.values,
    named,
    'value',
    one => one.id,
    one => one.name,
  );
export const partyAt = (doc: Doc, named: string): number =>
  namedIn(
    doc.parties,
    named,
    'party',
    one => one.id,
    one => one.name,
    'parties',
  );
export const attemptAt = (doc: Doc, named: string): number =>
  namedIn(
    doc.attempts,
    named,
    'attempt',
    one => one.id,
    one => one.name,
  );
/* the place of a wish, by its party and its value; -1 where that party has none of it */
export const wishAt = (doc: Doc, party: number, value: number): number =>
  doc.wishes.findIndex(one => one.party === nth(doc.parties, party).id && one.value === nth(doc.values, value).id);
export const influenceAt = (doc: Doc, from: number, to: number): number =>
  doc.influences.findIndex(one => one.from === nth(doc.values, from).id && one.to === nth(doc.values, to).id);

/* a whole number within bounds, where one is given */
export function boundArg(args: Args, name: string, least: number, most: number): number | undefined {
  const value = numberArg(args, name);
  if (value !== undefined && (!Number.isInteger(value) || value < least || value > most)) {
    throw new Error(`${name} is a whole number from ${least} to ${most}.`);
  }
  return value;
}
export const percentArg = (args: Args, name: string): number | undefined => boundArg(args, name, LEAST, MOST);
/* a yes or a no, where one is given */
export function flagArg(args: Args, name: string): boolean | undefined {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'boolean') {
    throw new Error(`${name} is true or false.`);
  }
  return value;
}
/* how sure an influence is, where it is given */
export function certaintyArg(args: Args): TensionCertainty | undefined {
  const given = textArg(args, 'certainty', true);
  const found = CERTAINTIES.find(one => one === given);
  if (given && !found) {
    throw new Error(`certainty is one of ${CERTAINTIES.join(', ')}.`);
  }
  return found;
}
/* a text that '' takes away; undefined where it was not given */
export function clearedArg(args: Args, name: string): string | undefined {
  return args[name] === undefined || args[name] === null ? undefined : textArg(args, name, true);
}
/* what a wish says, as far as it is given */
export const wishArgs = (args: Args): Partial<Pick<TensionWish, 'wants' | 'room' | 'strength' | 'because'>> => {
  const [wants, room] = [percentArg(args, 'wants'), boundArg(args, 'room', 0, MOST_ROOM)];
  const [strength, because] = [
    boundArg(args, 'strength', STRENGTHS.least, STRENGTHS.most),
    clearedArg(args, 'because'),
  ];
  return {
    ...(wants === undefined ? {} : { wants }),
    ...(room === undefined ? {} : { room }),
    ...(strength === undefined ? {} : { strength }),
    ...(because === undefined ? {} : { because }),
  };
};

/* who a setting leaves out and what each of them misses, in words */
export function leftOut(doc: Doc, judge: Judged = judged(doc)): string {
  if (!doc.wishes.length) {
    return 'No party has a wish yet, so nobody can be left out.';
  }
  if (!judge.left.length) {
    return 'Nobody is left out as it is set.';
  }
  const each = judge.left.map(party => {
    const misses = doc.wishes
      .filter(wish => wish.party === party && Math.abs(judge.beyond.get(wish.id) ?? 0) > 0.5)
      .map(wish => {
        const by = judge.beyond.get(wish.id) ?? 0;
        return `${valueNamed(doc, wish.value)} is ${Math.round(Math.abs(by))} too ${by > 0 ? 'high' : 'low'}`;
      });
    return `${partyNamed(doc, party)} (${judge.moods.get(party)}: ${misses.join('; ')})`;
  });
  return `Left out as it is set: ${each.join(', ')}.`;
}

/** The graph in words. */
export function describe(doc: Doc): string {
  const [at, followers] = [settled(doc), followersOf(doc)];
  const judge = judged(doc, at);
  const values = doc.values.map(value => {
    const where = Math.round(at.get(value.id) ?? value.at);
    const how = followers.has(value.id) ? ', follows from others' : value.decided ? ', decided' : '';
    return `- "${value.name}" (id ${value.id}) is at ${where}${how}; 0 is ${value.low}, 100 is ${value.high}`;
  });
  const parties = doc.parties.map(party => {
    const wishes = doc.wishes
      .filter(wish => wish.party === party.id)
      .map(
        wish =>
          `\n  - wants "${valueNamed(doc, wish.value)}" at ${wish.wants}, with room ${wish.room}, strength ${wish.strength}${wish.because ? `, because: ${wish.because}` : ', why is not asked yet'}`,
      );
    return `- "${party.name}" (id ${party.id}${party.need ? ', a need of the situation' : ''}): ${judge.moods.get(party.id) === 'silent' ? 'no wish yet' : judge.moods.get(party.id)}${wishes.join('')}`;
  });
  const influences = doc.influences.map(
    one =>
      `- "${valueNamed(doc, one.to)}" follows from "${valueNamed(doc, one.from)}": effect ${one.effect}, ${one.certainty === 'guess' ? 'a guess' : one.certainty}${one.claimed ? `, claimed by ${one.claimed}` : ''}`,
  );
  const attempts = doc.attempts.map(attempt => {
    const left = judged(doc, settled(doc, settingsOf(attempt))).left.map(party => partyNamed(doc, party));
    return `- "${attempt.name}" (id ${attempt.id}): ${attempt.settings.map(one => `${valueNamed(doc, one.value)} ${one.at}`).join(', ')}; leaves out ${left.join(', ') || 'nobody'}`;
  });
  const findings = findingsOf(doc).map(finding => `- ${finding.message}`);
  const part = (title: string, lines: readonly string[]): string[] => (lines.length ? [title, ...lines] : []);
  return [
    `${doc.values.length} values, ${doc.parties.length} parties and needs, ${doc.wishes.length} wishes. ${leftOut(doc, judge)}`,
    ...part('Values, in their order round the wheel:', values),
    ...part('Parties and needs:', parties),
    ...part('Influences:', influences),
    ...part('Kept attempts:', attempts),
    ...part('What is wrong:', findings),
  ].join('\n');
}
