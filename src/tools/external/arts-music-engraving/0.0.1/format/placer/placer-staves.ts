/* The staves, voices and lyrics a score has so far. */
import type { From, Lyrics, Problem, Repeat, Staff, StaffGroup, StaffKind, Voice } from '../types';
import type { Rational } from '../rational';
import type { ContextWith, Music } from '../music';
import { type Place, lengthOf } from '../place';

/** The staves, voices and lyrics a score has so far. */
export abstract class StavesOfScore {
  readonly root: StaffGroup;
  protected readonly staves: Staff[] = [];
  protected readonly lyricsFor: Array<{ voice: string; lyrics: Lyrics; staff?: Staff | undefined }> = [];
  readonly checks: Array<{ at: Rational; from: From }> = [];
  /* the voice music last went into, which \addlyrics follows */
  protected lastVoice: Voice | undefined;
  /* the parts of voices that \change Staff moved to another staff, which are put on it once every staff is there */
  protected readonly moved: Array<{ staff: string; voice: Voice }> = [];
  private made = 0;
  /* the repeats played, as each staff writes them */
  readonly repeats: Repeat[] = [];
  protected readonly problems: Problem[];
  constructor(from: From, problems: Problem[]) {
    this.problems = problems;

    this.root = { type: 'group', kind: 'none', children: [], from };
  }
  protected staffIn(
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
  protected voiceIn(staff: Staff, id?: string, hidden?: boolean): Voice {
    const voice: Voice = { id: id ?? `${staff.id}-voice-${staff.voices.length + 1}`, events: [], role: 0, hidden };
    staff.voices.push(voice);
    return voice;
  }
  /* the staff and voice an event goes into: those in place, else made for it */
  protected ensure(place: Place, from: From): { staff: Staff; voice: Voice } {
    const staff = place.staff ?? this.staffIn(place.group, 'Staff', from);
    const voice = place.voice ?? staff.voices[0] ?? this.voiceIn(staff);
    return { staff, voice };
  }
  protected findVoice(id: string): { staff: Staff; voice: Voice } | undefined {
    for (const staff of this.staves) {
      const voice = staff.voices.find(one => one.id === id);
      if (voice) {
        return { staff, voice };
      }
    }
    return undefined;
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
  protected lyrics(music: Music, at: Rational, place: Place, _given: ContextWith, voice?: Voice): void {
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
  protected changed(name: string, place: Place, from: From): void {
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
  protected readonly owners = new Map<Voice, Voice>();
  private readonly homes = new Map<Voice, Staff>();
  protected readonly away = new Map<Voice, Voice>();
}
