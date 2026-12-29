/* A structural formula shared with others: it is shared as the text of its file, so what two people change at once in
   different molecules both lands, each as the edit the diagram or the agent made. */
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
import { newEmptyFile } from '../../disk/starter';
import { readCml } from '../../format/read-cml';
import { structureOf } from '../../format/model';
import { formulaOf } from '../../format/chemistry';
import { present } from '../../../../../../core/platform/present';

const run = (text: string, name: string, args: Record<string, unknown>): string =>
  present(
    present(
      agent.functions.find(one => one.name === name),
      'agent.functions.find(one => one.name === name)',
    ).run(text, args).document,
    "present(agent.functions.find(one => one.name === name), '...",
  );

test('two people changing different molecules at once both keep what they changed', () => {
  const chemistry = formOfSharing(form);
  assert.equal(chemistry.kind, 'chemistry-structural-formulas');
  const two = run(run(newEmptyFile(), 'add_molecule', { smiles: 'CCO', title: 'Ethanol' }), 'add_molecule', {
    smiles: 'O',
    title: 'Water',
  });
  const start = chemistry.sharedOf(two);
  assert.equal(chemistry.docOf(start), two, 'the text is shared to the character');
  const [ethanol, water] = structureOf(readCml(two)).molecules;
  const hostText = run(two, 'change_atom', {
    atom: present(present(ethanol, 'ethanol').atoms[2], "present(ethanol, 'ethanol').atoms[2]").id,
    element: 'S',
  });
  const guestText = run(two, 'change_atom', {
    atom: present(present(water, 'water').atoms[0], "present(water, 'water').atoms[0]").id,
    charge: 1,
  });
  const host = chemistry.sharedOf(hostText, start);
  let held: Shared = applied(
    start,
    mergedChange(start, sentChange(changeOf(start, host, chemistry.lines), start, chemistry.lines), chemistry.lines),
    chemistry.lines,
  );
  const guest = chemistry.sharedOf(guestText, start);
  const sent = sentChange(changeOf(start, guest, chemistry.lines), start, chemistry.lines);
  held = applied(held, mergedChange(held, sent, chemistry.lines), chemistry.lines);
  const merged = structureOf(readCml(chemistry.docOf(held) as string)).molecules;
  assert.deepEqual(
    merged.map(molecule => formulaOf(molecule)),
    ['C2H6S', 'H3O+'],
  );
});
