/* How bank/GeneralUser-GS.sf3 is made (PROVENANCE.md): GeneralUser GS's SoundFont 2 file, read by spessasynth_core, every
   sample of it compressed as Ogg Vorbis by ffmpeg's libvorbis at the quality given (4 unless said otherwise), and written
   again as a SoundFont 3 file, which keeps every preset, instrument, loop and modulator as it was.
   node src/tools/libraries/library-soundfont/0.0.1/bank/make.mjs <GeneralUser-GS.sf2> <GeneralUser-GS.sf3> [quality] */
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { SoundBankLoader, AudioFiles } from 'spessasynth_core';
import { runProgram } from '../../../../../../scripts/programs.mjs';
const [input, output, quality = '4'] = process.argv.slice(2);
const bank = SoundBankLoader.fromArrayBuffer(readFileSync(input).buffer);
const dir = mkdtempSync(join(tmpdir(), 'sf3-'));
let done = 0;
for (const sample of bank.samples) {
  if (AudioFiles.isCompressed(sample.getRawData()) || sample.sampleRate === 0 || sample.sampleLength < 2) {
    continue;
  }
  const audio = sample.getAudioData();
  const raw = join(dir, 'in.f32');
  writeFileSync(raw, Buffer.from(audio.buffer, audio.byteOffset, audio.byteLength));
  const ogg = join(dir, 'out.ogg');
  const ran = runProgram('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-f',
    'f32le',
    '-ar',
    String(sample.sampleRate),
    '-ac',
    '1',
    '-i',
    raw,
    '-c:a',
    'libvorbis',
    '-q:a',
    quality,
    ogg,
  ]);
  if (ran.status !== 0) {
    throw new Error(ran.error?.message ?? String(ran.stderr));
  }
  sample.setRawData(new Uint8Array(readFileSync(ogg)), sample.sampleLength);
  done++;
}
writeFileSync(output, Buffer.from(bank.writeSF3()));
console.log(`${done} of ${bank.samples.length} samples compressed`);
