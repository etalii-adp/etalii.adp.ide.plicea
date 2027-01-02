/* The knowledge tables of the examples: each is a file of its level that reads as a table. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Part } from '../../../../../core/disk/project';
import { readTable } from '../disk/disk';
import { PROJECT } from '../document';
import {
  AI_ACT,
  AI_WAVE,
  EVERYONE_IS_RIGHT,
  BUSY,
  LOOK_AGAIN,
  NOT_THE_PHONE,
  REPAIR_CAFE,
  FOUR_YEARS,
  WHO_LIGHTS,
  PARTNER,
  BEST_YEAR,
  LAUGH,
  ONE_BOX,
  WHY_LATE,
  NEW_YEAR,
  STILL_CODE,
  STILL_MEAT,
  WHO_IS_MIA,
  I_EARNED_THIS_FACE,
  everyPart,
  examples,
  FIELD_SERVICE,
  KNOWLEDGE,
  FUTURE_GENERATIONS,
  LITTER,
  ONE_OCEAN,
  OPENS,
  read,
  RED_CURTAIN,
  SHARED_WHEELS,
  ONE_SUBSTATION,
  ONE_WALL,
  WALLS,
  typeOf,
} from '../../../../../../test/support/for-tools';
import { present } from '../../../../../core/platform/present';

/* the knowledge tables of the examples: three in the project that opens, five in the knowledge management example
   four in the field service app and thirty in the projects of the videos, each a file of its level that reads as a table, and what a table names is there */
test('the examples hold their forty-seven knowledge tables, each an element of its level that reads as a table; a relation names a table of its example and rows that table holds, or elements of its project', () => {
  const tables: Array<[string, string, string]> = [
    [OPENS, 'delivery/releases.adp', 'Releases'],
    [OPENS, 'delivery/release-work.adp', 'Release work'],
    [OPENS, 'documentation/team.adp', 'Team'],
    [KNOWLEDGE, 'knowledge/technologies.adp', 'Technologies'],
    [KNOWLEDGE, 'knowledge/stakeholders.adp', 'Stakeholders'],
    [KNOWLEDGE, 'knowledge/milestones.adp', 'Milestones'],
    [KNOWLEDGE, 'knowledge/risks.adp', 'Risks'],
    [KNOWLEDGE, 'decide/decision-log.adp', 'Decision log'],
    [FIELD_SERVICE, 'knowledge/technicians.adp', 'Technicians'],
    [FIELD_SERVICE, 'knowledge/visit-kinds.adp', 'Kinds of visit'],
    [FIELD_SERVICE, 'knowledge/field-risks.adp', 'Risks in the field'],
    [FIELD_SERVICE, 'plan/decision-log.adp', 'Decision log'],
    [AI_WAVE, 'knowledge/technologies.adp', 'Technologies'],
    [AI_WAVE, 'knowledge/metrics.adp', 'Metrics'],
    [AI_WAVE, 'knowledge/companies.adp', 'Companies'],
    [AI_ACT, 'knowledge/ai-systems.adp', 'AI systems'],
    [ONE_OCEAN, 'high-seas/countries.adp', 'Countries'],
    [ONE_OCEAN, 'high-seas/threats.adp', 'Threats'],
    [ONE_OCEAN, 'high-seas/places.adp', 'Places'],
    [ONE_OCEAN, 'high-seas/species.adp', 'Species'],
    [FUTURE_GENERATIONS, 'investing/investments.adp', 'Investments'],
    [FUTURE_GENERATIONS, 'investing/studies.adp', 'Studies'],
    [LITTER, 'litter/what-we-found.adp', 'What we found'],
    [LITTER, 'litter/what-may-cause-it.adp', 'What may cause it'],
    [LITTER, 'litter/what-was-tried.adp', 'What was tried'],
    [SHARED_WHEELS, 'design/who-asks-what.adp', 'Who asks what'],
    [EVERYONE_IS_RIGHT, 'housing/is-it-true.adp', 'Is it true'],
    [EVERYONE_IS_RIGHT, 'housing/who-can-live-with-what.adp', 'Who can live with what'],
    [ONE_SUBSTATION, 'north-hyde/who-lost-the-power.adp', 'Who lost the power'],
    [ONE_SUBSTATION, 'north-hyde/who-knew-what.adp', 'Who knew what'],
    [RED_CURTAIN, 'understanding/why-is-this-file-here.adp', 'Why is this file here'],
    [ONE_WALL, 'one-wall/does-it-still-hold.adp', 'Does it still hold'],
    [BUSY, 'thinking/what-github-wrote-down.adp', 'What GitHub wrote down'],
    [LOOK_AGAIN, 'everyday/what-a-phone-is-made-of.adp', 'What a phone is made of'],
    [REPAIR_CAFE, 'the-cafe/repairs.adp', 'Repairs'],
    [REPAIR_CAFE, 'the-cafe/volunteers.adp', 'Volunteers'],
    [NOT_THE_PHONE, 'the-breakfast-table/what-was-measured.adp', 'What was measured'],
    [FOUR_YEARS, 'the-report/the-numbers.adp', 'The numbers'],
    [WHO_LIGHTS, 'midnight/what-was-counted.adp', 'What was counted'],
    [PARTNER, 'a-boy-and-a-machine/what-was-measured.adp', 'What was measured'],
    [BEST_YEAR, 'three-companies/year-against-year.adp', 'Year against year'],
    [LAUGH, 'silly-science/every-prize.adp', 'Every prize'],
    [ONE_BOX, 'a-tangled-world/when-somebody-made-it-clear.adp', 'When somebody made it clear'],
    [WALLS, 'research/who-cracked-what.adp', 'Who cracked what'],
    [WHY_LATE, 'railway-2026/month-by-month.adp', 'Month by month'],
    [WHY_LATE, 'railway-2026/what-is-known.adp', 'What is known'],
    [WHY_LATE, 'railway-2026/still-open.adp', 'Still open'],
    [NEW_YEAR, 'around-the-world/every-new-year.adp', 'Every new year'],
    [STILL_CODE, 'the-paths-we-took/what-we-know.adp', 'What we know, and from where'],
    [STILL_MEAT, 'on-the-plate/what-we-know.adp', 'What we know, and from where'],
    [WHO_IS_MIA, 'our-audience/what-we-know.adp', 'What we know, and from where'],
    [I_EARNED_THIS_FACE, 'who-we-sell-to/what-we-know.adp', 'What we know, and from where'],
    [I_EARNED_THIS_FACE, 'who-we-sell-to/the-portfolio.adp', 'The portfolio'],
  ];
  /* every knowledge table of the examples is in the list: none is there that this test does not read */
  const kept = Object.entries(examples)
    .filter(([, text]) => /^kind: adp\/knowledge-designer@/m.test(text))
    .map(([path]) => path)
    .sort();
  assert.deepEqual(kept, tables.map(([folder, path]) => `${folder}/${path}`).sort());
  for (const folder of new Set(tables.map(([of]) => of))) {
    const elements = new Map<string, Part>();
    everyPart(read(folder), part => elements.set(part.id, part));
    /* the tables of this example, by their id */
    const held = new Map(
      tables
        .filter(([of]) => of === folder)
        .map(([, path, name]) => {
          const table = readTable(present(examples[`${folder}/${path}`], 'examples[`${folder}/${path}`]'));
          assert.ok(!('error' in table), `examples/${folder}/${path} does not read as a table`);
          const element = elements.get(table.identity.id);
          assert.equal(element?.name, name, `examples/${folder}/${path} is not the element ${name} of its level`);
          assert.equal(typeOf(element.kind), 'adp/knowledge-designer');
          assert.equal(element.disk, path.slice(path.lastIndexOf('/') + 1));
          assert.equal(element.adp, true, `${name} is not kept as an .adp of its own`);
          return [table.identity.id, { name, table: table.table }] as const;
        }),
    );
    for (const [id, { name, table }] of held) {
      const typed = new Map(table.properties.map(property => [property.id, property]));
      for (const property of table.properties) {
        if (property.type !== 'relation' || property.target === PROJECT) {
          continue;
        }
        assert.ok(
          held.has(property.target ?? id),
          `"${property.name}" of ${name} names a table that is none of examples/${folder}`,
        );
      }
      for (const row of table.rows) {
        for (const cell of row.cells ?? []) {
          const property = typed.get(cell.property);
          assert.ok(property, `the row ${row.id} of ${name} has a cell of no property: ${cell.property}`);
          if (property.target === PROJECT) {
            for (const { row: named } of cell.rows ?? []) {
              assert.ok(
                elements.has(named),
                `"${property.name}" of the row ${row.id} of ${name} names ${named}, which is no element of examples/${folder}`,
              );
            }
            continue;
          }
          const target = present(held.get(property.target ?? id), 'held.get(property.target ?? id)');
          for (const { row: named } of cell.rows ?? []) {
            assert.ok(
              target.table.rows.some(one => one.id === named),
              `"${property.name}" of the row ${row.id} of ${name} names the row ${named}, which ${target.name} does not hold`,
            );
          }
        }
      }
    }
  }
});
