/* What a score of LilyPond offers the agent a person set (etalii.adp spec 120, FR-050, contracts/agent.md): its books,
   staves and bars, the events of bars, and the functions that change it as the Properties, the Toolbox and the context
   menu of the designer do, through the same edits (format/edit.ts). Every function takes things of their own kinds: a
   staff its number, a pitch a step, an alteration and an octave, a duration one of the values of a note, a place a bar
   and the number of the note in it. Only read_music, write_music and add_part speak LilyPond: a part, a verse or a
   chorus read and written whole, in absolute pitches, so that a song takes a few calls rather than one per bar. A function works on the file of one item: the
   music a score includes from another file is changed on that file's own item. Each change answers the problems it
   caused. Nothing here reads a disk. */
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import { type Doc, describe } from './describe';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { functions } from './functions';
import { readLily } from '../../format/reading/syntax';
import { meta } from './meta';

export const agent: AgentForm<Doc> = {
  name: 'music',
  about:
    'A score is music written in LilyPond, which the designer engraves as sheet music. Read it with read_score first. Write whole parts, verses and choruses with write_music (or add_part for a new instrument) as LilyPond in absolute pitches, a few bars to a whole part per call; read_music gives a part back in the same form. For one note, read_bars names it by its bar and its number in that bar, which set_note, add_mark and the others take. Staves are named by their number from 1. Pitches are steps with octaves in scientific pitch (C4 is middle C). Music a score includes from another file is changed on the item of that file.',
  read: source => source,
  write: doc => doc,
  unread: doc => readLily(doc).fault?.message,
  describe,
  functions: withMeta(functions, meta),
};
