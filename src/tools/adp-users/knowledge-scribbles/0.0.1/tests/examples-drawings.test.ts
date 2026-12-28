/* The drawings of the examples: each is a file of its level that reads as a Scribbles document. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Part } from '../../../../../core/disk/project';
import { everyPart, examples, KNOWLEDGE, OPENS, read, typeOf } from '../../../../../../test/support/for-tools';
import { nth } from '../../../../../core/platform/present';

/* the drawings of the examples (spec 100, FR-037): each a file of its level, read as a Scribbles document */
test('the examples hold their three Scribbles documents, each an element of its level under its own name', () => {
  const drawings: Array<[string, string, string]> = [
    [OPENS, 'documentation/platform-sketch.adp', 'Platform sketch'],
    [OPENS, 'ingestion/smart-meter-data-flow.adp', 'Smart meter data flow'],
    [KNOWLEDGE, 'explore/charging-day.adp', 'Charging day'],
  ];
  for (const [folder, path, name] of drawings) {
    assert.ok(examples[`${folder}/${path}`], `examples/${folder}/${path} is not a file of the examples`);
    const found: Part[] = [];
    everyPart(read(folder), part => {
      if (part.name === name) {
        found.push(part);
      }
    });
    assert.equal(found.length, 1, `examples/${folder} has no one element named ${name}`);
    assert.equal(typeOf(nth(found, 0).kind), 'adp/knowledge-scribbles');
    assert.equal(nth(found, 0).disk, path.slice(path.lastIndexOf('/') + 1));
    assert.equal(nth(found, 0).adp, true, `${name} is not kept as an .adp of its own`);
  }
});
