/* What each function of the score's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta; etalii.adp spec 120, contracts/agent.md). */
import type { AgentFunctionMeta } from '../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  read_score: {
    title: 'Read a score',
    effect: { does: 'reads' },
    when: 'Use it first, to learn the books and staves of the score and how they are named.',
  },
  read_bars: {
    title: 'Read bars of a staff',
    effect: { does: 'reads' },
    when: 'Use it before changing notes, to learn the number of each note in its bar.',
    examples: [{ staff: '1', from: 1, to: 4 }],
  },
  set_lyrics: {
    title: 'Set the lyrics of a staff',
    effect: { does: 'changes' },
    examples: [{ staff: '1', verse: 1, words: 'Twin -- kle, twin -- kle, lit -- tle star' }],
  },
  set_header: {
    title: 'Set a header field of a score',
    effect: { does: 'changes' },
    examples: [{ field: 'title', value: 'Evening Song' }],
  },
  insert_notes: {
    title: 'Add notes to a staff',
    effect: { does: 'adds' },
    when: 'Use it to write music after a note that is there; a new score has one rest to write after.',
    examples: [
      {
        staff: '1',
        after: { bar: 1, index: 1 },
        notes: [
          { pitches: [{ step: 'e', octave: 4 }], duration: '4' },
          {
            pitches: [
              { step: 'g', octave: 4 },
              { step: 'c', octave: 5 },
            ],
            duration: '2',
            dots: 1,
          },
          { duration: '8' },
        ],
      },
      {
        staff: 'Drums',
        notes: [
          { drums: ['bd', 'hh'], duration: '8' },
          { drums: ['hh'], duration: '8' },
          { drums: ['sn', 'hh'], duration: '8' },
          { drums: ['hh'], duration: '8' },
        ],
      },
    ],
  },
  set_note: {
    title: 'Change a note',
    effect: { does: 'changes' },
    examples: [
      { staff: '1', at: { bar: 2, index: 3 }, field: 'pitch', pitches: [{ step: 'f', alter: 1, octave: 5 }] },
      { staff: 'Violin', at: { bar: 4, index: 1 }, field: 'duration', duration: '2', dots: 1 },
    ],
  },
  add_mark: {
    title: 'Add a mark to notes',
    effect: { does: 'adds', repeatable: true },
    when: 'A mark a note has already is not written twice.',
    examples: [
      { staff: '1', from: { bar: 1, index: 1 }, mark: 'dynamic', value: 'mf' },
      { staff: '1', from: { bar: 1, index: 1 }, to: { bar: 2, index: 4 }, mark: 'slur' },
    ],
  },
  transpose: {
    title: 'Transpose bars of a score',
    effect: { does: 'changes', repeatable: false },
    examples: [{ from: 1, to: 8, octaves: 1 }],
  },
  set_staff: {
    title: 'Name a staff or set its clef',
    effect: { does: 'changes', repeatable: true },
    examples: [
      { staff: '1', instrument: 'Flute', short_name: 'Fl.' },
      { staff: '2', clef: 'bass' },
    ],
  },
  add_staff: {
    title: 'Add an instrument',
    effect: { does: 'adds', repeatable: false },
    examples: [
      { instrument: 'Viola', clef: 'alto' },
      { instrument: 'Cello', clef: 'bass', after: '2' },
      { instrument: 'Drums', clef: 'percussion' },
    ],
  },
  remove_staff: {
    title: 'Remove an instrument',
    effect: { does: 'removes', repeatable: false },
    examples: [{ staff: 'Viola' }],
  },
  set_bar: {
    title: 'Set the key or time from a bar',
    effect: { does: 'changes', repeatable: true },
    examples: [
      { staff: '1', bar: 9, key: { tonic: 'g', mode: 'major' } },
      { staff: '1', bar: 1, time: { beats: 6, unit: 8 } },
    ],
  },
  place_mark: {
    title: 'Put a slur or hairpin above or below',
    effect: { does: 'changes', repeatable: true },
    examples: [{ staff: '1', at: { bar: 2, index: 1 }, mark: 'slur', direction: 'up' }],
  },
  group_notes: {
    title: 'Make a chord or two voices',
    effect: { does: 'changes', repeatable: false },
    examples: [
      { staff: '1', from: { bar: 1, index: 1 }, to: { bar: 1, index: 3 }, how: 'chord' },
      { staff: 'Piano', from: { bar: 2, index: 1 }, to: { bar: 2, index: 2 }, how: 'voices' },
    ],
  },
  remove: {
    title: 'Remove notes or marks',
    effect: { does: 'removes' },
    examples: [{ staff: '2', from: { bar: 3, index: 1 }, to: { bar: 3, index: 4 }, what: 'notes' }],
  },
};
