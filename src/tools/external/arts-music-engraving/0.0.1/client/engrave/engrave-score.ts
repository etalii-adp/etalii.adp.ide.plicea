/* Engraves a score: its systems, broken into lines, and the lines spread over the pages. */
import type { Book, Headers, ScoreMusic } from '../../format/types';
import { type Sheet, sheetOf } from './paper';
import type { Bravura, StaffSign, SystemSign } from '../../../../../libraries/library-vexflow/0.0.1/client/public';
import {
  BOTTOM_STRETCH,
  type Engraved,
  type EngravedPage,
  type EngravedSystem,
  type Extent,
  GROUP_DISTANCE,
  GROUP_STRETCH,
  PAGE_FOOT,
  PAGE_HEAD,
  PAGE_TOP,
  STAFF_DISTANCE,
  STAFF_STRETCH,
  SYSTEM_GAP,
  SYSTEM_LEAST,
  SYSTEM_LINES,
  SYSTEM_STRETCH,
  type Title,
  extentOf,
  nearest,
  titlesOf,
} from './engrave';
import type { Plan } from './columns';
import { planOf } from './plan-of';
import { type State, barWidth, breaksOf, openingWidth, statesOf, stretchFor } from './breaking';
import { syllablesOf } from './signs';
import { present } from '../../../../../../core/platform/present';
import { staffSign, startIds } from './staff-sign';

/* the width a staff's name takes at the left of a system */
const nameWidth = (name: string | undefined): number => (name ? name.length * 0.95 + 1.5 : 0);

/* engraves one score of a book into systems */
function systemsOf(score: ScoreMusic, index: number, sheet: Sheet, bravura: Bravura): EngravedSystem[] {
  const plan: Plan = planOf(score, bravura);
  if (!plan.bars.length || !plan.staves.length) {
    return [];
  }
  const states = statesOf(plan);
  const sung = syllablesOf(plan);
  const lineWidth = sheet.width - sheet.left - sheet.right;
  const names = plan.staves.map(
    staff => staff.staff.instrument ?? plan.groups.find(group => group.from === staff.index && group.name)?.name,
  );
  const shortNames = plan.staves.map(
    staff =>
      staff.staff.shortInstrument ??
      plan.groups.find(group => group.from === staff.index && group.shortName)?.shortName,
  );
  const firstIndent = Math.max(sheet.indent, ...names.map(nameWidth));
  const laterIndent = Math.max(0, ...shortNames.map(nameWidth));
  const widthOf = (line: number) => lineWidth - (line === 0 ? firstIndent : laterIndent);
  const lines = breaksOf(plan, states, widthOf, sheet.raggedLast, bravura);
  return lines.map((line, lineIndex): EngravedSystem => {
    const bars = plan.bars.slice(line.from, line.to);
    const lineStates = states.slice(line.from, line.to);
    const indent = lineIndex === 0 ? firstIndent : laterIndent;
    const opening: readonly State[] = present(lineStates[0], 'lineStates[0]');
    const showTime = line.from === 0 || present(bars[0], 'bars[0]').starts.size > 0;
    const start = openingWidth(opening, showTime, bravura);
    const last = lineIndex === lines.length - 1;
    const available = lineWidth - indent - start;
    let stretch = stretchFor(bars, available, bravura);
    if (last && (sheet.raggedLast || stretch > 1.6)) {
      stretch = Math.min(stretch, sheet.raggedLast ? 1 : 1.6);
    }
    const barX: number[] = [indent + start];
    for (const bar of bars) {
      barX.push(present(barX.at(-1), 'barX.at(-1)') + barWidth(bar, stretch, bravura));
    }
    const width = Math.min(lineWidth, present(barX.at(-1), 'barX.at(-1)'));
    const staves: StaffSign[] = [];
    let y = 0;
    let previous: Extent | undefined;
    let above = 0;
    let first: Extent | undefined;
    let springs = 0;
    const signs = plan.staves.map((staff, staffIndex) =>
      staffSign(
        plan,
        staff,
        bars,
        barX,
        stretch,
        present(opening[staffIndex], 'opening[staffIndex]'),
        lineStates.map(one => present(one[staffIndex], 'one[staffIndex]')),
        showTime,
        sung,
        bravura,
        0,
        lineIndex === 0 ? staff.staff.instrument : staff.staff.shortInstrument,
      ),
    );
    /* a staff with nothing but rests here is left out where the score's \layout asks it, as LilyPond's
       \RemoveEmptyStaves does, unless every staff is */
    const hiding = score.hideEmpty === 'all' || (score.hideEmpty === 'later' && lineIndex > 0);
    const sounding = (sign: StaffSign) =>
      !!sign.bare || sign.voices.some(voice => voice.some(note => !note.rest && note.pitches.length > 0));
    let shown = signs
      .map((_, index) => index)
      .filter(index => !hiding || sounding(present(signs[index], 'signs[index]')));
    if (!shown.length) {
      shown = signs.map((_, index) => index);
    }
    const holds = (group: { from: number; to: number }, at: number) => group.from <= at && at <= group.to;
    let before = -1;
    for (const staffIndex of shown) {
      const sign = present(signs[staffIndex], 'signs[staffIndex]');
      const extent = extentOf(sign);
      first ??= extent;
      if (previous) {
        const apart = plan.groups.some(group => holds(group, before) !== holds(group, staffIndex));
        const ink = 4 + nearest(previous, extent) + 1;
        springs += apart ? GROUP_STRETCH : STAFF_STRETCH;
        y += Math.max(apart ? GROUP_DISTANCE : STAFF_DISTANCE, ink);
      }
      /* the bar number LilyPond prints above every system but the first, and the marks above its bars */
      else {
        above = Math.max(extent.above, lineIndex > 0 ? 3 : 0, bars.some(bar => bar.above.length) ? 3 : 0);
      }
      staves.push({ ...sign, y });
      previous = extent;
      before = staffIndex;
    }
    /* the groups, by the indexes of the staves shown */
    const groups = plan.groups.flatMap(group => {
      const from = shown.findIndex(index => index >= group.from);
      const to = shown.filter(index => index <= group.to).length - 1;
      return from < 0 || to < from
        ? []
        : [{ kind: group.kind, from, to, name: lineIndex === 0 ? group.name : group.shortName }];
    });
    if (staves.length > 1 && !groups.some(group => group.from === 0 && group.to === staves.length - 1)) {
      groups.unshift({ kind: 'bracket', from: 0, to: staves.length - 1, name: undefined });
    }
    const sign: SystemSign = { width, left: indent, staves, groups, firstBar: present(bars[0], 'bars[0]').number };
    return {
      sign,
      x: sheet.left,
      y: 0,
      above,
      below: y + 4 + (previous?.below ?? 0),
      lines: y + 4,
      top: first?.aboveAt ?? new Map(),
      bottom: previous?.belowAt ?? new Map(),
      stretch: springs,
      firstBar: present(bars[0], 'bars[0]').number,
      lastBar: present(bars.at(-1), 'bars.at(-1)').number + present(bars.at(-1), 'bars.at(-1)').numbers - 1,
      score: index,
      pageBreak: present(bars.at(-1), 'bars.at(-1)').breakAfter === 'pageBreak',
    };
  });
}

/* what engraves one score of a book into systems: systemsOf itself, or one that keeps what it engraved, so that a
   score of the book that did not change is not engraved again */
export type SystemsOf = (score: ScoreMusic, index: number, engrave: () => EngravedSystem[]) => EngravedSystem[];

/* engraves a book on its paper: the systems of its scores, page by page, under its titles. The pages are broken as
   LilyPond's optimal page breaker does: each system is a rod, with springs between systems and below the last; a page
   holds its systems where the springs between them, squeezed to their least, let it; and of the ways to break the
   systems on the fewest pages or one more, the one whose pages need the least force to fill them is taken. */
export function engrave(book: Book, bravura: Bravura, systemsFor: SystemsOf = (_, __, made) => made()): Engraved {
  startIds();
  const sheet = sheetOf(book.paper);
  const bottom = sheet.height - sheet.bottom - PAGE_FOOT;
  const heading = titlesOf(book.headers, sheet, sheet.top);
  /* every system of the book in order, with the titles of its score where it is the score's first */
  const all: Array<{ system: EngravedSystem; headers?: Headers | undefined }> = [];
  book.scores.forEach((score, index) => {
    const titled = index > 0 || !book.headers.title;
    const own = titled && titlesOf(score.headers, sheet, 0).height > 0 ? score.headers : undefined;
    systemsFor(score, index, () => systemsOf(score, index, sheet, bravura)).forEach((system, at) =>
      all.push({ system, headers: at === 0 ? own : undefined }),
    );
  });
  /* the systems from..to on a page: where each stands at its natural distances, and what the page may give */
  const layout = (from: number, to: number) => {
    const first = from === 0;
    let y = first ? sheet.top + heading.height : sheet.top + PAGE_HEAD;
    const lowest = first ? 0 : sheet.top + PAGE_TOP;
    const places: Array<{ at: number; titles: Title[]; spring?: { natural: number; least: number } | undefined }> = [];
    let least = 0;
    let natural = 0;
    let stretch = BOTTOM_STRETCH;
    let before: EngravedSystem | undefined;
    for (let index = from; index < to; index++) {
      const { system, headers } = present(all[index], 'all[index]');
      const titles = headers ? titlesOf(headers, sheet, y).titles : [];
      if (headers) {
        y += titlesOf(headers, sheet, y).height;
      }
      let at: number;
      let spring: { natural: number; least: number } | undefined;
      if (before && !headers) {
        /* LilyPond's page breaker stacks systems by their whole extents, with a padding of one space between, or as
           far apart as the least distance between their staves, whichever is more; the spring above that reaches to
           the distance they keep where nothing presses them */
        const rod = Math.max(SYSTEM_LEAST, before.below - before.lines + 1 + system.above);
        spring = { natural: Math.max(SYSTEM_LINES, rod), least: rod };
        at = present(places.at(-1), 'places.at(-1)').at + before.lines + spring.natural;
        least += spring.natural - spring.least;
        stretch += SYSTEM_STRETCH;
      } else {
        at = Math.max(y + system.above, headers ? 0 : lowest);
      }
      /* a system is one rod to the page breaker: its staves keep their distances */
      stretch += system.stretch;
      places.push({ at, titles, spring });
      y = at + system.below + SYSTEM_GAP;
      natural = at + system.below;
      before = system;
    }
    return { places, room: bottom - natural, least, stretch };
  };
  /* the force a page needs to fill its height, or undefined where it cannot hold its systems; known once for each
     page, as the breaker asks again for every count of pages */
  const forces = new Map<number, number | undefined>();
  const forceOf = (from: number, to: number): number | undefined => {
    const key = from * (all.length + 1) + to;
    if (!forces.has(key)) {
      forces.set(key, pageForce(from, to));
    }
    return forces.get(key);
  };
  const pageForce = (from: number, to: number): number | undefined => {
    const { room, least, stretch } = layout(from, to);
    const last = to === all.length || present(all[to - 1], 'all[to - 1]').system.pageBreak;
    if (room >= 0) {
      return last || sheet.raggedBottom ? 0 : room / stretch;
    }
    if (room + least < 0) {
      return undefined;
    }
    return room / least;
  };
  /* LilyPond's optimal page breaker: the fewest pages the systems fit on, filling each as far as it holds, and
     then, of the ways to break them on that many pages or one more, the one whose pages need the least force */
  let fewest = 0;
  for (let from = 0; from < all.length; fewest++) {
    let to = from + 1;
    while (
      to < all.length &&
      !present(all[to - 1], 'all[to - 1]').system.pageBreak &&
      forceOf(from, to + 1) !== undefined
    ) {
      to++;
    }
    from = to;
  }
  const breakOn = (count: number): { cost: number; starts: number[] } => {
    /* best[n][to]: the least cost of n pages holding the systems before to */
    const best: Array<Array<{ cost: number; from: number }>> = [[{ cost: 0, from: 0 }]];
    for (let n = 1; n <= count; n++) {
      const row: Array<{ cost: number; from: number }> = [{ cost: Infinity, from: 0 }];
      for (let to = 1; to <= all.length; to++) {
        let found = { cost: Infinity, from: 0 };
        for (let from = to - 1; from >= 0; from--) {
          if (from < to - 1 && present(all[from], 'all[from]').system.pageBreak) {
            break;
          }
          const force = forceOf(from, to);
          const before = present(best[n - 1], 'best[n - 1]')[from]?.cost ?? Infinity;
          if (force === undefined) {
            if (from === to - 1 && before + 100 < found.cost) {
              found = { cost: before + 100, from };
            }
            break;
          }
          if (before + force * force < found.cost) {
            found = { cost: before + force * force, from };
          }
        }
        row.push(found);
      }
      best.push(row);
    }
    const starts: number[] = [];
    let to = all.length;
    for (let n = count; n > 0 && to > 0; n--) {
      const from = present(present(best[n], 'best[n]')[to], "present(best[n], 'best[n]')[to]").from;
      starts.unshift(from);
      to = from;
    }
    return {
      cost: present(present(best[count], 'best[count]')[all.length], "present(best[count], 'best[count]')[all.length]")
        .cost,
      starts,
    };
  };
  const fewer = breakOn(fewest);
  const more = breakOn(fewest + 1);
  const starts = (more.cost < fewer.cost ? more : fewer).starts;
  const pages: EngravedPage[] = [];
  starts.forEach((from, index) => {
    const to = starts[index + 1] ?? all.length;
    const { places, room, least } = layout(from, to);
    const page: EngravedPage = { number: index + 1, systems: [], titles: from === 0 ? [...heading.titles] : [] };
    /* a page that cannot hold its systems at their natural distances squeezes the springs between them alike */
    const squeeze = room < 0 && least > 0 ? Math.min(1, -room / least) : 0;
    let shift = 0;
    places.forEach((place, at) => {
      const { system } = present(all[from + at], 'all[from + at]');
      if (place.spring) {
        shift -= squeeze * (place.spring.natural - place.spring.least);
      }
      page.titles.push(...place.titles.map(title => ({ ...title, y: title.y + shift })));
      page.systems.push({ ...system, y: place.at + shift });
    });
    pages.push(page);
  });
  if (!pages.length) {
    pages.push({ number: 1, systems: [], titles: heading.titles });
  }
  if (!sheet.raggedBottom) {
    for (const one of pages.slice(0, -1)) {
      spread(one, bottom);
    }
  }
  return { sheet, pages };
}

/* the systems of a full page spread down to its last line */
function spread(page: EngravedPage, bottom: number): void {
  const systems = page.systems;
  if (systems.length < 2) {
    return;
  }
  const last = present(systems.at(-1), 'systems.at(-1)');
  const room = bottom - (last.y + last.below);
  if (room <= 0) {
    return;
  }
  const each = Math.min(room / (systems.length - 1), 12);
  systems.forEach((system, index) => {
    (system as { y: number }).y += each * index;
  });
}
