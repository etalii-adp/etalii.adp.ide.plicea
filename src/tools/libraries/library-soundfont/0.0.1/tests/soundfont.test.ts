/* Real instruments for a preview of music (Peter's card, 2026-12-17): the name of a staff says its instrument of General
   MIDI in the languages scores are written in, a dynamic how hard it is played, and the bank plays each instrument a
   tool asks for as sound, by SpessaSynth as a page runs it. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { BasicSoundBank, SoundBankLoader, SpessaSynthProcessor } from 'spessasynth_core';
import { programOf, programOfMidi, velocityOf } from '../public';
import { present } from '../../../../../core/platform/present';

const FOLDER = 'src/tools/libraries/library-soundfont/0.0.1';
const BANK = join(FOLDER, 'bank', 'GeneralUser-GS.sf3');

test('a name of a staff says its instrument, in the words scores are written in, the longer names first', () => {
  const said: Array<[string | undefined, number | undefined]> = [
    ['Flute', 73],
    ['Flauti', 73],
    ['Oboi', 68],
    ['Clarinet in A', 71],
    ['Bassoon', 70],
    ['Fagotti', 70],
    ['French Horn in A', 60],
    ['4 Corni in F', 60],
    ['Trumpet in D', 56],
    ['Violino I.', 40],
    ['Violin II', 40],
    ['Viola', 41],
    ['Violoncello.', 42],
    ['Cello and Bass', 42],
    ['Double Bass', 43],
    ['Pianoforte.', 0],
    ['Soprano', 52],
    ['Bass', 52],
    ['Singstimme.', 52],
    ['Timpani', 47],
    ['Electric Guitar', 27],
    ['Distortion Guitar', 30],
    ['Rhythm Guitar', 30],
    ['Acoustic Guitar', 25],
    ['Guitar', 24],
    ['Bass Guitar', 33],
    ['Electric Bass', 33],
    ['Lead Vocals', 53],
    ['Backing Vocals', 52],
    ['Electric Piano', 4],
    ['Rhodes', 4],
    ['Keys', 0],
    ['Hammond Organ', 16],
    ['Synth Pad', 89],
    ['Synth Bass', 38],
    ['Tenor Sax', 66],
    ['Baritone Sax', 67],
    ['Brass Section', 61],
    ['Pan Flute', 75],
    ['Ukulele', 24],
    ['Fiddle', 40],
    ['Steel Drums', 114],
    ['Tubular Bells', 14],
    ['Instrument', undefined],
    ['', undefined],
    [undefined, undefined],
  ];
  for (const [name, program] of said) {
    assert.equal(programOf(name), program, `${name} sounds as program ${program}`);
  }
});

test('a dynamic says how hard a note is played, softest to loudest', () => {
  const levels = ['ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff'].map(one =>
    present(velocityOf(one), 'velocityOf(one)'),
  );
  assert.deepEqual(
    [...levels].sort((a, b) => a - b),
    levels,
  );
  assert.ok(levels.every(one => one >= 1 && one <= 127));
  assert.equal(velocityOf('\\f'), velocityOf('f'));
  assert.equal(velocityOf('staccato'), undefined);
});

test('the bank is the one PROVENANCE.md names, and plays every instrument the tools ask for as sound', async () => {
  const file = readFileSync(BANK);
  const provenance = readFileSync(join(FOLDER, 'PROVENANCE.md'), 'utf8');
  assert.ok(provenance.includes(createHash('sha256').update(file).digest('hex')), 'PROVENANCE.md names the bank');
  await BasicSoundBank.ready;
  const bank = SoundBankLoader.fromArrayBuffer(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  const rate = 44100;
  const synth = new SpessaSynthProcessor(rate, { eventsEnabled: false, maxBufferSize: 2048 });
  synth.soundBankManager.addSoundBank(bank, 'generaluser', 0, false);
  await synth.ready;
  for (const program of [0, 40, 41, 42, 43, 52, 56, 60, 68, 70, 71, 73]) {
    synth.stopAll(true);
    synth.programChange(0, program);
    synth.noteOn(0, 60, 96);
    const left = new Float32Array(rate / 2);
    const right = new Float32Array(rate / 2);
    for (let at = 0; at < left.length; at += 2048) {
      synth.process(left, right, at, Math.min(2048, left.length - at));
    }
    const peak = left.reduce((most, one) => Math.max(most, Math.abs(one)), 0);
    assert.ok(peak > 0.01, `program ${program} sounds (peak ${peak})`);
    assert.ok(peak < 1, `program ${program} does not clip (peak ${peak})`);
  }
});

test("LilyPond's midiInstrument names are General MIDI's programs, in its order", () => {
  assert.equal(programOfMidi('acoustic grand'), 0);
  assert.equal(programOfMidi('distorted guitar'), 30);
  assert.equal(programOfMidi('electric bass (pick)'), 34);
  assert.equal(programOfMidi('"overdriven guitar"'), 29);
  assert.equal(programOfMidi('gunshot'), 127);
  assert.equal(programOfMidi('kazoo'), undefined);
  assert.equal(programOfMidi(undefined), undefined);
});
