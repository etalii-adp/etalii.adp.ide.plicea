/* What a page may use of SpessaSynth and GeneralUser GS (Peter's card, 2026-12-17): a synthesizer of the instruments of
   General MIDI that renders into the buffers it is given, so the page plays it by its own Web Audio as it likes, ahead
   of time. Both are loaded the first time one is asked for: the bank, compressed as SoundFont 3 (bank/make.mjs), and
   SpessaSynth with the Ogg Vorbis decoder it reads it with. It renders in the page and needs no worklet, which the
   pages' content security policy would not load from a blob. */

import type * as Spessa from 'spessasynth_core';

export { programOf, programOfMidi, velocityOf } from '../public';

/* a synthesizer: its channels play a program each, and it renders what they play into two channels of sound */
export interface Synth {
  readonly rate: number;
  /* the program of General MIDI a channel plays, counted from 0; channel 9 is the drums of General MIDI */
  program: (channel: number, program: number) => void;
  /* a note of a channel starts or stops, its key as MIDI counts them (60 is middle C), its velocity from 1 to 127 */
  on: (channel: number, key: number, velocity: number) => void;
  off: (channel: number, key: number) => void;
  /* every note stops at once */
  silence: () => void;
  /* adds count frames of sound to left and right from start on */
  render: (left: Float32Array, right: Float32Array, start: number, count: number) => void;
}

/* the bank, read once */
let reading: Promise<{ core: typeof Spessa; bank: Spessa.BasicSoundBank }> | undefined;
const bankOf = (): NonNullable<typeof reading> =>
  (reading ??= Promise.all([
    import('spessasynth_core'),
    // @ts-expect-error -- esbuild hands a file imported as bytes over as a Uint8Array, which TypeScript has no type for
    import('../bank/GeneralUser-GS.sf3', { with: { type: 'bytes' } }),
  ]).then(async ([core, file]) => {
    const bytes = (file as { default: Uint8Array }).default;
    await core.BasicSoundBank.ready;
    const bank = core.SoundBankLoader.fromArrayBuffer(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
    );
    return { core, bank };
  }));

/* the most frames the synthesizer renders at once */
const MOST = 2048;

/* a synthesizer at a sample rate, with GeneralUser GS loaded */
export async function synthOf(rate: number): Promise<Synth> {
  const { core, bank } = await bankOf();
  const synth = new core.SpessaSynthProcessor(rate, { eventsEnabled: false, maxBufferSize: MOST });
  synth.soundBankManager.addSoundBank(bank, 'generaluser', 0, false);
  await synth.ready;
  return {
    rate,
    program: (channel, program) => {
      synth.programChange(channel, program);
    },
    on: (channel, key, velocity) => {
      synth.noteOn(channel, key, Math.max(1, Math.min(127, Math.round(velocity))));
    },
    off: (channel, key) => {
      synth.noteOff(channel, key);
    },
    silence: () => {
      synth.stopAll(true);
    },
    render: (left, right, start, count) => {
      for (let at = start; at < start + count; at += MOST) {
        synth.process(left, right, at, Math.min(MOST, start + count - at));
      }
    },
  };
}
