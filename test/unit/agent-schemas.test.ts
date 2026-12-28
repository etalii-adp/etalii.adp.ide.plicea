/* That every function a tool offers the agent has parameters a model's API takes: JSON Schema of draft 2020-12, with
   names an API takes, and, for a function of a tool's document, no parameter "item" of its own beside the id of the
   document it is given (src/core/service/workspace/agent/schemas.ts). Anthropic refuses the whole request over one
   function that is not, so one wrong function stopped the agent (2026-12-19: the Hierarchical requirement designer's
   "item" stood twice in "required"). The check is written out, as a guest's page may not compile one; it is held here
   to the meta-schema of 2020-12 through Ajv. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  agentFunctionFaults,
  documentFunctionFaults,
  faultSaid,
  schemaFaults,
} from '../../src/core/service/workspace/agent/schemas';
import type { AgentParameters } from '../../src/core/platform/service/agent';
import Ajv2020 from 'ajv/dist/2020.js';
import { agentForms } from '../../src/core/loader/service/agents';
import { userTools } from '../../src/core/loader/set';
import { standIn } from '../support/stand-in';

/* the meta-schema of JSON Schema 2020-12 itself, which the check written out in schemas.ts is held to here */
const ajv = new Ajv2020({ strict: false });
const metaFaults = (schema: unknown): string[] =>
  ajv.validateSchema(JSON.parse(JSON.stringify(schema)) as object)
    ? []
    : (ajv.errors ?? []).map(error => `${error.instancePath} ${error.message}`);

test('every function a tool offers the agent has parameters a model would take', () => {
  assert.deepEqual(
    agentFunctionFaults().map(({ name, faults }) => faultSaid(name, faults)),
    [],
  );
});

test('every function a tool offers the agent is JSON Schema 2020-12 by its own meta-schema, as it is offered', () => {
  for (const [, form] of agentForms()) {
    for (const one of form.functions) {
      const offered = {
        type: 'object',
        properties: { item: { type: 'string', description: 'The id.' }, ...one.parameters.properties },
        required: ['item', ...(one.parameters.required ?? [])],
      };
      assert.deepEqual(metaFaults(offered), [], `${form.name}_${one.name}`);
    }
  }
  for (const one of userTools().functions ?? []) {
    for (const fn of one.functions) {
      assert.deepEqual(metaFaults(fn.parameters), [], `${one.named.name}_${fn.name}`);
    }
  }
});

test('parameters a model would refuse are found, and why, as the meta-schema finds them', () => {
  const twice = {
    type: 'object',
    properties: { into: { type: 'string', description: 'x' } },
    required: ['into', 'into'],
  } as const satisfies AgentParameters;
  assert.match(schemaFaults(twice).join(), /twice/);
  assert.ok(metaFaults(twice).length);
  const badName = {
    type: 'object',
    properties: { 'two words': { type: 'string', description: 'x' } },
  } as const satisfies AgentParameters;
  assert.match(schemaFaults(badName).join(), /two words is no name/);
  const badType = standIn<AgentParameters>({
    type: 'object',
    properties: { when: { type: 'date', description: 'x' } },
  });
  assert.ok(schemaFaults(badType).length);
  assert.ok(metaFaults(badType).length);
  const badBound = standIn<AgentParameters>({
    type: 'object',
    properties: { tags: { type: 'array', description: 'x', items: { type: 'string' }, maxItems: -1 } },
  });
  assert.match(schemaFaults(badBound).join(), /maxItems/);
  assert.ok(metaFaults(badBound).length);
  const fine = {
    type: 'object',
    properties: {
      into: { type: 'string', description: 'x', minLength: 1 },
      tags: { type: 'array', description: 'x', items: { type: 'string' }, maxItems: 3 },
    },
    required: ['into'],
  } as const satisfies AgentParameters;
  assert.deepEqual(schemaFaults(fine), []);
  assert.deepEqual(metaFaults(fine), []);
  assert.deepEqual(documentFunctionFaults(fine), []);
});

test('a function of a document may not name a parameter "item", which is the id of the document', () => {
  const own = {
    type: 'object',
    properties: { item: { type: 'string', description: 'An item, by its number.' } },
    required: ['item'],
  } as const satisfies AgentParameters;
  assert.deepEqual(schemaFaults(own), []);
  assert.match(documentFunctionFaults(own).join(), /"item"/);
});
