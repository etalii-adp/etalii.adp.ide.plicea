/* The bars, voices and staves of a whole score, with every event in its place. */
import type { Book, MusicEvent, Problem, Repeat, Score, ScoreMusic, StaffGroup, Voice } from './types';
import { Placer } from './placer';
import { type Rational, ZERO, add, compare, div, max, rational, same, sub } from './rational';
import { present, nonEmpty } from '../../../../../core/platform/present';
import type { BookDraft, Read } from '../format/read';

/* every voice of a group of staves */
export function voicesOf(group: StaffGroup): Voice[] {
  return group.children.flatMap(child => (child.type === 'group' ? voicesOf(child) : child.voices));
}

/* every event of a group of staves */
export function eventsOf(group: StaffGroup): MusicEvent[] {
  return group.children.flatMap(child =>
    child.type === 'group' ? eventsOf(child) : child.voices.flatMap(voice => voice.events),
  );
}

/* The bars of a score: from the time signatures (4/4 until the first) and an upbeat at its start; each event gets the
   number of its bar, a rest of whole bars how many it lasts, and a bar check inside a bar is a problem. */
function timing(placer: Placer, end: Rational, problems: Problem[]): ScoreMusic['bars'] {
  const events = eventsOf(placer.root);
  const changes = events
    .filter(event => event.kind === 'time' || event.kind === 'partial')
    .sort((a, b) => compare(a.at, b.at));
  /* a cadenza holds the bar it is in open until it ends; a bar number set counts on from there */
  const timings = events.filter(event => event.kind === 'timing').sort((a, b) => compare(a.at, b.at));
  /* each voice's cadenzas, and where those of several voices overlap, the one from the first start to the last end */
  const each: Array<{ from: Rational; to: Rational }> = [];
  for (const voice of voicesOf(placer.root)) {
    let opened: Rational | undefined;
    for (const one of voice.events) {
      if (one.kind !== 'timing') {
        continue;
      }
      if (one.value === 'cadenzaOn' && !opened) {
        opened = one.at;
      }
      if (one.value === 'cadenzaOff' && opened) {
        each.push({ from: opened, to: one.at });
        opened = undefined;
      }
    }
    if (opened) {
      each.push({ from: opened, to: end });
    }
  }
  each.sort((a, b) => compare(a.from, b.from));
  const cadenzas: Array<{ from: Rational; to: Rational }> = [];
  for (const one of each) {
    const last = cadenzas.at(-1);
    if (last && compare(one.from, last.to) <= 0) {
      last.to = max(last.to, one.to);
    } else {
      cadenzas.push({ ...one });
    }
  }
  const numbers = timings
    .filter(one => one.value?.startsWith('barNumber='))
    .map(one => ({ at: one.at, number: Number(present(one.value, 'one.value').slice('barNumber='.length)) }));
  let cadenza = 0;
  let numbered = 0;
  const bars: Array<{ at: Rational; time: string; number: number }> = [];
  let time = '4/4';
  let measure = rational(1);
  let at = ZERO;
  let number = 1;
  let index = 0;
  /* an upbeat at the start: its bar is as long as it */
  const upbeat = changes.find(change => change.kind === 'partial' && same(change.at, ZERO));
  const timeAt0 = changes.find(change => change.kind === 'time' && same(change.at, ZERO));
  if (timeAt0?.value) {
    time = timeAt0.value;
    const [n, d] = time.split('/').map(Number);
    measure = rational(present(n, 'n'), present(d, 'd'));
  }
  if (upbeat?.value) {
    const [n, d] = upbeat.value.split('/').map(Number);
    bars.push({ at: ZERO, time, number: 0 });
    at = rational(present(n, 'n'), present(d, 'd'));
  }
  while (compare(at, end) < 0 || (!bars.length && same(at, end))) {
    while (index < changes.length && compare(present(changes[index], 'changes[index]').at, at) <= 0) {
      const change = present(changes[index++], 'changes[index++]');
      if (change.kind === 'time' && change.value) {
        time = change.value;
        const [n, d] = time.split('/').map(Number);
        measure = rational(present(n, 'n'), present(d, 'd'));
      }
    }
    /* a cadenza where a bar would start stands between the bars: the bar starts after it */
    while (cadenza < cadenzas.length && same(present(cadenzas[cadenza], 'cadenzas[cadenza]').from, at)) {
      at = present(cadenzas[cadenza++], 'cadenzas[cadenza++]').to;
    }
    if (compare(at, end) >= 0 && bars.length) {
      break;
    }
    while (numbered < numbers.length && compare(present(numbers[numbered], 'numbers[numbered]').at, at) <= 0) {
      number = present(numbers[numbered++], 'numbers[numbered++]').number;
    }
    bars.push({ at, time, number: number++ });
    let next = add(at, measure);
    /* the bar a cadenza is in lasts as long as the cadenza more */
    while (cadenza < cadenzas.length && compare(present(cadenzas[cadenza], 'cadenzas[cadenza]').from, next) < 0) {
      next = add(
        next,
        sub(present(cadenzas[cadenza], 'cadenzas[cadenza]').to, present(cadenzas[cadenza], 'cadenzas[cadenza]').from),
      );
      cadenza++;
    }
    at = next;
    if (bars.length > 100000) {
      break;
    }
  }
  if (!bars.length) {
    bars.push({ at: ZERO, time, number: 1 });
  }
  const barOf = (moment: Rational): number => {
    let low = 0;
    let high = bars.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (compare(present(bars[middle], 'bars[middle]').at, moment) <= 0) {
        low = middle;
      } else {
        high = middle - 1;
      }
    }
    return low;
  };
  for (const event of events) {
    const bar = present(bars[barOf(event.at)], 'bars[barOf(event.at)]');
    event.bar = bar.number;
    if (event.kind === 'fullBarRest') {
      const [n, d] = bar.time.split('/').map(Number);
      const bars = div(event.length, rational(present(n, 'n'), present(d, 'd')));
      event.bars = Math.max(1, Math.round(bars.n / bars.d));
    }
  }
  for (const check of placer.checks) {
    const bar = bars[barOf(check.at)];
    /* a bar check where a cadenza starts or ends stands between bars too */
    const between = cadenzas.some(c => same(c.from, check.at) || same(c.to, check.at));
    if (bar && !between && !same(bar.at, check.at) && compare(check.at, end) < 0) {
      const into = sub(check.at, bar.at);
      problems.push({
        message: `The bar does not add up: this bar check falls ${into.n}/${into.d} of a whole note into bar ${bar.number}.`,
        severity: 'warning',
        from: check.from,
      });
    }
  }
  return bars;
}

function placeBook(
  draft: BookDraft,
  index: number,
  problems: Problem[],
  titleOf: (book: BookDraft, index: number) => string,
  read: Read,
): Book {
  /* a book takes the headers and paper written outside any book, as LilyPond's books inherit them */
  return {
    id: `book-${index + 1}`,
    kind: draft.kind,
    title: titleOf(draft, index),
    headers: { ...read.headers, ...draft.headers },
    paper: {
      size: draft.paper.size ?? read.paper.size,
      landscape: draft.paper.landscape ?? read.paper.landscape,
      staffSize: draft.paper.staffSize ?? read.paper.staffSize,
      values: { ...read.paper.values, ...draft.paper.values },
    },
    from: draft.from,
    /* a score only heard (\midi, no \layout) is left out where another one is drawn, as it mostly is the same music
       written out for MIDI */
    scores: (draft.scores.some(score => !score.heardOnly)
      ? draft.scores.filter(score => !score.heardOnly)
      : draft.scores
    ).map(score => {
      const placer = new Placer(score.from, problems);
      const end = placer.place(score.music, ZERO, { group: placer.root, factor: rational(1), grace: false });
      placer.finish();
      const length = eventsOf(placer.root).reduce((most, event) => max(most, add(event.at, event.length)), end);
      return {
        headers: score.headers,
        ...(score.hideEmpty ? { hideEmpty: score.hideEmpty } : {}),
        music: placer.root,
        bars: timing(placer, length, problems),
        length,
        ...(placer.repeats.length ? { repeats: outermost(placer.repeats) } : {}),
        from: score.from,
      };
    }),
  };
}

/* the repeats of a score once each, as every staff writes them, leaving out those inside another one, in their order */
function outermost(repeats: readonly Repeat[]): Repeat[] {
  const endOf = (one: Repeat) => one.alternatives.at(-1)?.end ?? one.end;
  const sorted = [...repeats].sort((a, b) => compare(a.at, b.at) || compare(endOf(b), endOf(a)));
  const kept: Repeat[] = [];
  for (const one of sorted) {
    const last = kept.at(-1);
    if (last && compare(one.at, endOf(last)) < 0) {
      continue;
    }
    kept.push(one);
  }
  return kept;
}

/* The score of what was read: its books, each with its scores placed in staves and bars. */
export function placeScore(read: Read): Score {
  const problems = [...read.problems];
  const titleOf = (book: BookDraft, index: number): string =>
    nonEmpty(book.headers.title) ??
    nonEmpty(book.scores.find(score => nonEmpty(score.headers.title) ?? score.headers.piece)?.headers.title) ??
    nonEmpty(book.scores.find(score => score.headers.piece)?.headers.piece) ??
    nonEmpty(read.books.length === 1 ? read.headers.title : '') ??
    `${book.kind === 'score' ? 'Score' : book.kind === 'book' ? 'Book' : 'Book part'} ${index + 1}`;
  /* a score that holds no staff, as music at the top that only sets something, is no score; a book of none is left
     out of the books shown, as a cover of text alone is */
  const books = read.books
    .map((book, index) => placeBook(book, index, problems, titleOf, read))
    .map(book => ({ ...book, scores: book.scores.filter(score => score.music.children.length) }))
    .filter(book => book.scores.length)
    .map((book, index) => ({ ...book, id: `book-${index + 1}` }));
  return {
    files: read.files,
    version: read.version,
    language: read.language,
    headers: read.headers,
    paper: read.paper,
    books,
    variables: read.variables,
    gaps: read.gaps,
    problems,
  };
}
