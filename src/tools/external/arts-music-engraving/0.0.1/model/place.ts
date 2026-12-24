/* Music placed in staves and voices, each event at its moment (etalii.adp spec 120, data-model.md), as LilyPond's
   contexts place it: \new Staff and the groups of staves make what they say, music with no staff of its own goes into
   one made for it, << { } \\ { } >> makes voices on one staff, lyrics follow the voice they are given or are written
   beside, tuplets scale their notes and grace notes take no time. The bars come from the time signatures and an
   upbeat, and a bar check that falls inside a bar is a problem where it is written. */
import type { BookDraft, Read } from '../format/read';
import { GROUP_CONTEXTS, STAFF_CONTEXTS } from '../format/read';
import { copyOf, type ContextWith, type Music } from '../format/music';
import { add, compare, div, max, mul, rational, same, sub, ZERO, type Rational } from './rational';
import type {
  Book,
  Duration,
  From,
  GroupKind,
  Lyrics,
  MusicEvent,
  Problem,
  Repeat,
  Score,
  ScoreMusic,
  Staff,
  StaffGroup,
  StaffKind,
  Voice,
} from './types';
import { present } from '../../../../../core/platform/present';

/* how long a duration lasts, as a fraction of a whole note; once for each duration, which reading a score again
   mostly shares */
const LENGTHS = new WeakMap<Duration, Rational>();
/* How long a duration is, as a fraction of a whole note. */
export function lengthOf(duration: Duration): Rational {
  let known = LENGTHS.get(duration);
  if (!known) {
    LENGTHS.set(duration, (known = lengthNow(duration)));
  }
  return known;
}
function lengthNow(duration: Duration): Rational {
  let length = duration.log >= 0 ? rational(1, 2 ** duration.log) : rational(2 ** -duration.log);
  let dot = length;
  for (let i = 0; i < duration.dots; i++) {
    dot = mul(dot, rational(1, 2));
    length = add(length, dot);
  }
  return mul(length, duration.factor);
}

interface Place {
  readonly group: StaffGroup;
  readonly staff?: Staff;
  readonly voice?: Voice;
  readonly factor: Rational;
  readonly grace: boolean;
  /* inside \repeat tremolo: every note bears the strokes of a tremolo */
  readonly tremolo?: boolean;
}

/* the placing of one \score */
class Placer {
  readonly root: StaffGroup;
  private readonly staves: Staff[] = [];
  private readonly lyricsFor: Array<{ voice: string; lyrics: Lyrics; staff?: Staff }> = [];
  readonly checks: Array<{ at: Rational; from: From }> = [];
  /* the voice music last went into, which \addlyrics follows */
  private lastVoice: Voice | undefined;
  /* the parts of voices that \change Staff moved to another staff, which are put on it once every staff is there */
  private readonly moved: Array<{ staff: string; voice: Voice }> = [];
  private made = 0;
  /* the repeats played, as each staff writes them */
  readonly repeats: Repeat[] = [];

  constructor(
    from: From,
    private readonly problems: Problem[],
  ) {
    this.root = { type: 'group', kind: 'none', children: [], from };
  }

  private staffIn(
    group: StaffGroup,
    kind: StaffKind,
    from: From,
    id?: string,
    given: ContextWith = {},
    ends?: number,
  ): Staff {
    const staff: Staff = {
      type: 'staff',
      id: id ?? `staff-${++this.made}`,
      kind,
      instrument: given.instrument,
      shortInstrument: given.shortInstrument,
      ...(given.midi ? { midi: given.midi } : {}),
      voices: [],
      lyrics: [],
      from,
      ends,
    };
    group.children.push(staff);
    this.staves.push(staff);
    return staff;
  }
  private voiceIn(staff: Staff, id?: string, hidden?: boolean): Voice {
    const voice: Voice = { id: id ?? `${staff.id}-voice-${staff.voices.length + 1}`, events: [], role: 0, hidden };
    staff.voices.push(voice);
    return voice;
  }
  /* the staff and voice an event goes into: those in place, else made for it */
  private ensure(place: Place, from: From): { staff: Staff; voice: Voice } {
    const staff = place.staff ?? this.staffIn(place.group, 'Staff', from);
    const voice = place.voice ?? staff.voices[0] ?? this.voiceIn(staff);
    return { staff, voice };
  }
  private findVoice(id: string): { staff: Staff; voice: Voice } | undefined {
    for (const staff of this.staves) {
      const voice = staff.voices.find(one => one.id === id);
      if (voice) {
        return { staff, voice };
      }
    }
    return undefined;
  }

  /* places music at a moment, and answers the moment it ends */
  place(music: Music, at: Rational, place: Place): Rational {
    switch (music.t) {
      case 'seq': {
        let now = at;
        let started = at;
        let here = place;
        for (const item of music.items) {
          /* music that made the staff it is in goes on in it */
          const onGroup = item.t === 'set' && GROUP_CONTEXTS.has(item.context);
          if (!here.staff && item.t !== 'context' && item.t !== 'sim' && !onGroup) {
            const made = this.ensure(here, 'from' in item ? item.from : item.event.from);
            here = { ...here, staff: made.staff, voice: made.voice };
          }
          if (item.t === 'change') {
            this.changed(item.staff, here, item.from);
            continue;
          }
          /* after grace notes stand at a fraction of the note before them, and take no time */
          if (item.t === 'grace' && item.after) {
            this.place(item, add(started, mul(sub(now, started), item.after)), here);
            continue;
          }
          started = now;
          now = this.place(item, now, here);
        }
        return now;
      }
      case 'sim': {
        let end = at;
        if (music.voices) {
          const staff = place.staff ?? this.ensure(place, music.from).staff;
          const parts: Voice[] = [];
          music.items.forEach((item, index) => {
            const voice =
              index === 0 && place.voice
                ? place.voice
                : (this.findVoice(`${staff.id}-part-${index + 1}`)?.voice ??
                  this.voiceIn(staff, `${staff.id}-part-${index + 1}`));
            voice.role = index + 1;
            parts.push(voice);
            end = max(end, this.place(item, at, { ...place, staff, voice }));
          });
          if (place.voice) {
            place.voice.role = 0;
          }
          if (music.combined && parts.length === 2) {
            combine(present(parts[0], 'parts[0]'), present(parts[1], 'parts[1]'), at, end);
          }
          return end;
        }
        for (const item of music.items) {
          end = max(end, this.place(item, at, place));
        }
        return end;
      }
      case 'event': {
        const draft = music.event;
        const written = this.ensure(place, draft.from).voice;
        /* a voice that \change Staff moved goes on on the other staff, until it changes back */
        const voice = this.away.get(written) ?? written;
        this.lastVoice = voice;
        const length = place.grace
          ? ZERO
          : draft.duration && !['partial'].includes(draft.kind)
            ? mul(lengthOf(draft.duration), place.factor)
            : (draft.length ?? ZERO);
        const event: MusicEvent = {
          kind: draft.kind,
          at,
          length,
          duration: draft.duration && { ...draft.duration, factor: mul(draft.duration.factor, place.factor) },
          notes: draft.notes,
          marks:
            place.tremolo && draft.notes
              ? [...draft.marks, { kind: 'tremolo', value: 'between', direction: 'default', from: draft.from }]
              : draft.marks,
          grace: place.grace,
          value:
            draft.kind === 'partial' && draft.duration
              ? `${lengthOf(draft.duration).n}/${lengthOf(draft.duration).d}`
              : draft.value,
          bars: draft.bars,
          bar: 0,
          ...(draft.drums ? { drums: true } : {}),
          from: draft.from,
        };
        voice.events.push(event);
        return add(at, length);
      }
      case 'context': {
        const type = music.type;
        if (GROUP_CONTEXTS.has(type)) {
          const group: StaffGroup = {
            type: 'group',
            kind: type as GroupKind,
            instrument: music.with.instrument,
            shortInstrument: music.with.shortInstrument,
            ...(music.with.midi ? { midi: music.with.midi } : {}),
            children: [],
            from: music.from,
          };
          place.group.children.push(group);
          return this.place(music.music, at, { ...place, group, staff: undefined, voice: undefined });
        }
        if (STAFF_CONTEXTS.has(type)) {
          const known = !music.create && music.id ? this.staves.find(one => one.id === music.id) : undefined;
          const kind: StaffKind = [
            'RhythmicStaff',
            'DrumStaff',
            'TabStaff',
            'ChordNames',
            'FiguredBass',
            'Dynamics',
          ].includes(type)
            ? (type as StaffKind)
            : 'Staff';
          const written = bracedOf(music.music);
          const ends =
            written && written.file === music.from.file && written.start >= music.from.end ? written.end : undefined;
          const staff = known ?? this.staffIn(place.group, kind, music.from, music.id, music.with, ends);
          return this.place(music.music, at, { ...place, staff, voice: undefined });
        }
        if (type === 'Voice' || type === 'CueVoice' || type === 'NullVoice' || type === 'DrumVoice') {
          /* as LilyPond finds a context by its name: a voice of that name on the staff in place, and only where no staff
             is in place, one anywhere; on another staff a voice of the same name is one of its own */
          const known = !music.id
            ? undefined
            : place.staff
              ? (() => {
                  const voice = place.staff.voices.find(one => one.id === music.id);
                  return voice && { staff: place.staff, voice };
                })()
              : this.findVoice(music.id);
          const staff = known?.staff ?? place.staff ?? this.ensure(place, music.from).staff;
          const voice = known?.voice ?? this.voiceIn(staff, music.id, type === 'NullVoice');
          return this.place(music.music, at, { ...place, staff, voice });
        }
        if (type === 'Lyrics') {
          this.lyrics(music.music, at, place, music.with);
          return at;
        }
        return this.place(music.music, at, place);
      }
      case 'lyrics':
      case 'lyricsto':
        this.lyrics(music, at, place, {});
        return at;
      case 'addlyrics': {
        const end = this.place(music.music, at, place);
        const voice = this.lastVoice;
        for (const lyrics of music.lyrics) {
          this.lyrics(lyrics, at, place, {}, voice);
        }
        return end;
      }
      case 'set': {
        const timing =
          music.property === 'currentBarNumber' && /^\d+$/.test(music.value)
            ? `barNumber=${music.value}`
            : music.property === 'skipBars'
              ? music.value.includes('#t')
                ? 'compress'
                : 'expand'
              : undefined;
        if (timing) {
          const { voice } = this.ensure(place, music.from);
          voice.events.push({
            kind: 'timing',
            at,
            length: ZERO,
            marks: [],
            grace: false,
            value: timing,
            bar: 0,
            from: music.from,
          });
          return at;
        }
        const target = GROUP_CONTEXTS.has(music.context) ? place.group : (place.staff ?? place.group);
        if (music.property === 'instrumentName') {
          target.instrument = music.value;
        }
        if (music.property === 'shortInstrumentName') {
          target.shortInstrument = music.value;
        }
        if (music.property === 'midiInstrument') {
          target.midi = music.value;
        }
        if (music.property === 'transposition') {
          target.transpose = Number(music.value) || 0;
        }
        return at;
      }
      case 'voice': {
        const { voice } = this.ensure(place, music.from);
        voice.role = music.role;
        return at;
      }
      case 'repeat': {
        if (music.type === 'unfold') {
          let now = at;
          const count = Math.max(1, music.count);
          for (let i = 0; i < count; i++) {
            now = this.place(copy(music.music), now, place);
            const alternative = music.alternatives.length
              ? music.alternatives[Math.max(0, i - (count - music.alternatives.length))]
              : undefined;
            if (alternative) {
              now = this.place(copy(alternative), now, place);
            }
          }
          return now;
        }
        const marker = (kind: 'repeat' | 'volta', value: string, when: Rational, length = ZERO) => {
          const { voice } = this.ensure(place, music.from);
          voice.events.push({ kind, at: when, length, marks: [], grace: false, value, bar: 0, from: music.from });
        };
        /* a tremolo between notes: its notes drawn as long as the whole, with the strokes of the tremolo */
        if (music.type === 'tremolo') {
          const count = Math.max(1, music.count);
          return this.place(music.music, at, { ...place, factor: mul(place.factor, rational(count)), tremolo: true });
        }
        if (music.type === 'percent') {
          this.problems.push({
            message: 'A percent repeat is drawn written out.',
            severity: 'warning',
            from: music.from,
          });
          let now = at;
          for (let i = 0; i < Math.max(1, music.count); i++) {
            now = this.place(copy(music.music), now, place);
          }
          return now;
        }
        if (music.type === 'volta' || music.type === 'segno') {
          marker('repeat', 'start', at);
        }
        let now = this.place(music.music, at, place);
        const played = {
          at,
          end: now,
          count: Math.max(1, music.count),
          alternatives: [] as Array<{ at: Rational; end: Rational }>,
        };
        this.repeats.push(played);
        if (!music.alternatives.length) {
          marker('repeat', 'end', now);
          return now;
        }
        const first = music.count - music.alternatives.length + 1;
        music.alternatives.forEach((alternative, index) => {
          const numbers =
            index === 0 ? Array.from({ length: first }, (_, n) => n + 1).join(', ') : String(first + index);
          const start = now;
          const end = this.place(alternative, now, place);
          played.alternatives.push({ at: start, end });
          marker('volta', `${numbers}.`, start, sub(end, start));
          if (index < music.alternatives.length - 1) {
            marker('repeat', 'end', end);
          }
          now = end;
        });
        return now;
      }
      case 'times':
        return this.place(music.music, at, { ...place, factor: mul(place.factor, music.factor) });
      case 'grace':
        return this.place(music.music, at, { ...place, grace: true });
      case 'relative':
        return this.place(music.music, at, place);
      case 'check':
        this.checks.push({ at, from: music.from });
        return at;
      case 'change':
        return at;
      case 'gap': {
        const end = music.music ? this.place(music.music, at, place) : at;
        const { voice } = this.ensure(place, music.from);
        voice.events.push({
          kind: 'gap',
          at,
          length: sub(end, at),
          marks: [],
          grace: false,
          value: music.construct,
          bar: 0,
          from: music.from,
        });
        return end;
      }
    }
  }

  /* the lyrics of music, each with the name of the voice it follows where \lyricsto gives one */
  private collect(music: Music, at: Rational, follow?: string): Array<{ lyrics: Lyrics; follow?: string }> {
    if (music.t === 'lyricsto') {
      return this.collect(music.music, at, music.voice);
    }
    if (music.t === 'seq' || music.t === 'sim') {
      return music.items.flatMap(item => this.collect(item, at, follow));
    }
    if (music.t === 'context') {
      return this.collect(music.music, at, follow);
    }
    if (music.t !== 'lyrics') {
      return [];
    }
    return [
      {
        follow,
        lyrics: {
          voice: follow,
          at,
          syllables: music.syllables.map(one => ({
            text: one.text,
            hyphen: one.hyphen,
            extender: one.extender,
            length: one.duration && lengthOf(one.duration),
            from: one.from,
          })),
        },
      },
    ];
  }
  /* lyrics: under the staff of the voice they follow, else under the staff in place, or the last one made */
  private lyrics(music: Music, at: Rational, place: Place, _given: ContextWith, voice?: Voice): void {
    for (const made of this.collect(music, at, voice?.id)) {
      const staff = (voice && this.findVoice(voice.id)?.staff) ?? place.staff ?? this.staves.at(-1);
      if (made.follow && !voice) {
        this.lyricsFor.push({ voice: made.follow, lyrics: made.lyrics, staff });
      } else {
        staff?.lyrics.push(made.lyrics);
      }
    }
  }

  /* After \change Staff = "name", what the voice holds goes into a voice of its own on that staff, found once every
     staff is made, until it changes back to the staff it is written in. As in LilyPond, the change holds where it is
     made in the music and after it, not only in the braces it is written in. */
  private changed(name: string, place: Place, from: From): void {
    const { staff, voice } = this.ensure(place, from);
    const home = this.homes.get(voice) ?? staff;
    this.homes.set(voice, home);
    if (name === home.id) {
      this.away.delete(voice);
      return;
    }
    const id = `${voice.id}>${name}`;
    let moved = this.moved.find(one => one.voice.id === id)?.voice;
    if (!moved) {
      moved = { id, events: [], role: voice.role };
      this.moved.push({ staff: name, voice: moved });
      this.owners.set(moved, voice);
    }
    this.away.set(voice, moved);
  }
  /* the voice a moved part is of, the staff each such voice is written in, and where each voice is now */
  private readonly owners = new Map<Voice, Voice>();
  private readonly homes = new Map<Voice, Staff>();
  private readonly away = new Map<Voice, Voice>();

  /* lyrics given a voice by name go under its staff, once every voice is there */
  finish(): void {
    for (const { staff, voice } of this.moved) {
      if (!voice.events.length) {
        continue;
      }
      const own = present(this.owners.get(voice), 'this.owners.get(voice)');
      voice.role = own.role;
      const target = this.staves.find(one => one.id === staff);
      if (target) {
        target.voices.push(voice);
      } else {
        /* a staff that is not there: the music stays where it is written */
        own.events.push(...voice.events);
        own.events.sort((a, b) => compare(a.at, b.at));
      }
    }
    for (const { voice, lyrics, staff } of this.lyricsFor) {
      const found = this.findVoice(voice);
      if (!found) {
        (lyrics as { voice?: string }).voice = undefined;
      }
      (found?.staff ?? staff)?.lyrics.push(lyrics);
    }
  }
}

const copy = copyOf;

/* where music in braces or in << >> is written, through \relative, \fixed or \transpose before it: its end is where
   what follows the music may be written */
function bracedOf(music: Music): From | undefined {
  if (music.t === 'seq' || music.t === 'sim') {
    return music.from;
  }
  return music.t === 'relative' ? bracedOf(music.music) : undefined;
}

/* What \partCombine shows of two parts on one staff, as LilyPond 2.26 sets them: where both rest alike, one rest; where
   one part rests while the other plays, its rest is not shown (solo); notes in unison keep a head each. What is not shown stays in its voice as a spacer, so it keeps its place and the file's words. */
function combine(one: Voice, two: Voice, from: Rational, to: Rational): void {
  one.combined = true;
  two.combined = true;
  const within = (voice: Voice) =>
    voice.events.filter(event => compare(event.at, from) >= 0 && compare(event.at, to) < 0 && !event.grace);
  const sounding = (voice: Voice, start: Rational, end: Rational) =>
    within(voice).some(
      event =>
        (event.kind === 'note' || event.kind === 'chord') &&
        compare(event.at, end) < 0 &&
        compare(add(event.at, event.length), start) > 0,
    );
  const hide = (event: MusicEvent) => {
    (event as { kind: MusicEvent['kind'] }).kind = 'spacer';
  };
  const resting = (event: MusicEvent) => event.kind === 'rest' || event.kind === 'fullBarRest';
  const second = within(two);
  for (const event of within(one)) {
    const end = add(event.at, event.length);
    if (resting(event)) {
      const alike = second.find(
        other => resting(other) && same(other.at, event.at) && same(other.length, event.length),
      );
      if (alike) {
        hide(alike);
      } else if (sounding(two, event.at, end)) {
        hide(event);
      }
    }
  }
  for (const event of second) {
    if (resting(event) && sounding(one, event.at, add(event.at, event.length))) {
      hide(event);
    }
  }
}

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
    book.headers.title ||
    book.scores.find(score => score.headers.title || score.headers.piece)?.headers.title ||
    book.scores.find(score => score.headers.piece)?.headers.piece ||
    (read.books.length === 1 ? read.headers.title : '') ||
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
