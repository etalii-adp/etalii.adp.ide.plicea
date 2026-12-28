/* Places the events of a score in time: which bar and beat each falls on. */
import { compare } from './rational';
import { present } from '../../../../../core/platform/present';
import { PlacedMusic } from './placer/placer-place';

/* the placing of one \score */
export class Placer extends PlacedMusic {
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
