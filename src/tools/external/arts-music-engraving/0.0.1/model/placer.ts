/* Places the events of a score in time: which bar and beat each falls on. */
import type {
  From,
  GroupKind,
  Lyrics,
  MusicEvent,
  Problem,
  Repeat,
  Staff,
  StaffGroup,
  StaffKind,
  Voice,
} from './types';
import { type Rational, ZERO, add, compare, max, mul, rational, sub } from './rational';
import type { ContextWith, Music } from '../format/music';
import { type Place, bracedOf, combine, copy, lengthOf } from './place';
import { GROUP_CONTEXTS, STAFF_CONTEXTS } from '../format/read';
import { present } from '../../../../../core/platform/present';

/* the placing of one \score */
export class Placer {
  readonly root: StaffGroup;
  private readonly staves: Staff[] = [];
  private readonly lyricsFor: Array<{ voice: string; lyrics: Lyrics; staff?: Staff | undefined }> = [];
  readonly checks: Array<{ at: Rational; from: From }> = [];
  /* the voice music last went into, which \addlyrics follows */
  private lastVoice: Voice | undefined;
  /* the parts of voices that \change Staff moved to another staff, which are put on it once every staff is there */
  private readonly moved: Array<{ staff: string; voice: Voice }> = [];
  private made = 0;
  /* the repeats played, as each staff writes them */
  readonly repeats: Repeat[] = [];

  private readonly problems: Problem[];

  constructor(from: From, problems: Problem[]) {
    this.problems = problems;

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
  private collect(music: Music, at: Rational, follow?: string): Array<{ lyrics: Lyrics; follow?: string | undefined }> {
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
        (lyrics as { voice?: string | undefined }).voice = undefined;
      }
      (found?.staff ?? staff)?.lyrics.push(lyrics);
    }
  }
}
