/* A score shared with others (etalii.adp spec 120, FR-051, SC-008): it is shared as the text of its file, so what two
   people change at once on different staves both lands, each as the edit the designer or the agent made. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formOfSharing } from '../../../../../base/collaborate/0.0.1/service/forms';
import {
  applied,
  changeOf,
  mergedChange,
  sentChange,
  type Shared,
} from '../../../../../ide/ide-collaboration/0.0.1/public';
import { form } from '../../service/collaborate/collaborate';
import { agent } from '../../service/agent/agent';
import { present } from '../../../../../../core/platform/present';

const SCORE = String.raw`\version "2.26.0"
\header { title = "Duet" }

upper = \relative c'' { \time 3/4 g4 a b | c2. | }

lower = \relative c { \clef bass \time 3/4 c4 d e | f2. | }

\score {
  <<
    \new Staff \with { instrumentName = "Violin" } \upper
    \new Staff \with { instrumentName = "Cello" } \lower
  >>
}
`;
const edit = (text: string, args: Record<string, unknown>): string =>
  present(
    present(
      agent.functions.find(one => one.name === 'set_note'),
      "agent.functions.find(one => one.name === 'set_note')",
    ).run(text, args).document,
    "present(agent.functions.find(one => one.name === 'set_not...",
  );

test('two people changing notes on different staves at once both keep what they changed', () => {
  const music = formOfSharing(form);
  assert.equal(music.kind, 'arts-music-engraving');
  const start = music.sharedOf(SCORE);
  assert.equal(music.docOf(start), SCORE, 'the text is shared to the character');
  /* the host makes the violin's second note a quarter tone higher; a guest, from the score as it was, the cello's
     first bar's last note a half note */
  const hostText = edit(SCORE, {
    staff: 1,
    at: { bar: 1, index: 2 },
    field: 'pitch',
    pitches: [{ step: 'b', alter: -1, octave: 4 }],
  });
  const guestText = edit(SCORE, { staff: 2, at: { bar: 1, index: 3 }, field: 'duration', duration: 2 });
  const host = music.sharedOf(hostText, start);
  let held: Shared = applied(
    start,
    mergedChange(start, sentChange(changeOf(start, host, music.lines), start, music.lines), music.lines),
    music.lines,
  );
  const guest = music.sharedOf(guestText, start);
  const sent = sentChange(changeOf(start, guest, music.lines), start, music.lines);
  held = applied(held, mergedChange(held, sent, music.lines), music.lines);
  const merged = music.docOf(held) as string;
  assert.match(merged, /g4 bes b \|/, "the host's edit");
  assert.match(merged, /c4 d e2 \|/, "the guest's edit");
});
