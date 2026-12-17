# What library-soundfont is made of

The tool plays music with one bank of sounds kept here and three packages of npm, which Plicea's `package.json` names at exact versions (the last two through the first) and which no page loads until a person plays a score.

| Part | Version | Licence | What it gives |
| --- | --- | --- | --- |
| GeneralUser GS (`bank/GeneralUser-GS.sf3`) | 2.0.3 | GeneralUser GS License v2.0 (`LICENSE-GeneralUser-GS`) | The sounds: 261 instruments of General MIDI and Roland GS, and 13 drum kits, by S. Christian Collins |
| [spessasynth_core](https://www.npmjs.com/package/spessasynth_core) | 4.4.16 | Apache-2.0 (`LICENSE-SpessaSynth`) | The synthesizer that plays the bank, with its envelopes, filters, modulators, reverb and chorus |
| [stb-vorbis](https://www.npmjs.com/package/stb-vorbis) | 0.0.8 | Apache-2.0 (`LICENSE-stb-vorbis`) | The decoding of the bank's Ogg Vorbis samples, as WebAssembly |
| [fflate](https://www.npmjs.com/package/fflate) | 0.8.3 | MIT (`LICENSE-fflate`) | Compression spessasynth_core reads some banks with |

The bank was taken from [GeneralUser GS's repository](https://github.com/mrbumpy409/GeneralUser-GS) at `684543d5e5efaef08d02be50dcda8d552478fa60`, as `GeneralUser-GS.sf2`, and made smaller by `bank/make.mjs`: every sample compressed as Ogg Vorbis (ffmpeg's libvorbis, quality 4) and the bank written as SoundFont 3, with its presets, instruments, loops and modulators as they were. Its licence lets the bank be used, changed and packaged in software; `LICENSE-GeneralUser-GS` is its text as the repository carries it, with line ends of one character. The other licence texts are as the packages carry them.

| File | SHA-256 |
| --- | --- |
| `GeneralUser-GS.sf2`, as taken | `9575028c7a1f589f5770fccc8cff2734566af40cd26ed836944e9a5152688cfe` |
| `bank/GeneralUser-GS.sf3` | `74a942084b27834cf5ebae064a0797bb247ec0b5fa6328819b3c365b3e9043b0` |
| `LICENSE-GeneralUser-GS` | `88726e4b018fb66050054b6633a2996335b0f8fd4186251c20d0546fa0ab44fc` |
| `LICENSE-SpessaSynth` | `cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30` |
| `LICENSE-stb-vorbis` | `cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30` |
| `LICENSE-fflate` | `0a1df3a083d0c010560aa342e87959c8c1070e6fd54545741f083f22d0c8b551` |

What it does not do: it plays no file of music itself, only the notes a tool hands it; it renders in the page rather than in an audio worklet, which the pages' content security policy would not load from the package; and its instruments are those of General MIDI, so a staff sounds as the nearest of them, without bowings, breaths or articulations of its own.
