/* What every function a tool offers the agent tells it beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta; an experiment): a title, what calling it does, and examples that are
   arguments it takes; and how that reaches a model (its description) and a coding agent (MCP's title and tool
   annotations). None of it changes what a function does; the bounds a parameter tells are held, with the rest of it, by wrongArgs. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AgentParameters } from '../../src/core/platform/service/agent';
import { withMeta } from '../../src/core/platform/service/agent-kit';
import { agentForms } from '../../src/core/loader/service/agents';
import { userTools } from '../../src/core/loader/set';
import { annotationsOf, toldOf, wrongArgs } from '../../src/core/service/workspace/agent/tools';

const withItem = (parameters: AgentParameters): AgentParameters => ({
  type: 'object',
  properties: { item: { type: 'string', description: 'The id.' }, ...parameters.properties },
  required: ['item', ...(parameters.required ?? [])],
});

test('every function a tool offers the agent has a title, says what calling it does, and its examples are arguments it takes', () => {
  const forms = agentForms();
  assert.ok(forms.length > 0);
  for (const [, form] of forms)
    for (const one of form.functions) {
      const name = `${form.name}_${one.name}`;
      assert.ok(one.meta, `${name} tells the agent nothing beside its description`);
      assert.ok(one.meta.title.trim(), `${name} has no title`);
      assert.ok(['reads', 'adds', 'changes', 'removes'].includes(one.meta.effect.does), `${name} says no effect`);
      if (one.name.startsWith('remove_')) assert.equal(one.meta.effect.does, 'removes', `${name} takes away`);
      for (const example of one.meta.examples ?? []) {
        assert.equal(
          wrongArgs(withItem(one.parameters), { item: 'x', ...example }),
          undefined,
          `${name}: ${JSON.stringify(example)}`,
        );
      }
    }
});

test('every function a tool without a kind offers the agent has a title, an effect, and examples that are arguments it takes', () => {
  const named = userTools().functions ?? [];
  assert.ok(
    named.some(one => one.named.name === 'overpass'),
    'OSM Overpass offers its query',
  );
  for (const one of named)
    for (const fn of one.functions) {
      const name = `${one.named.name}_${fn.name}`;
      assert.ok(/^[A-Za-z0-9_]+$/.test(name), `${name} is no name an API takes`);
      assert.ok(fn.meta.title.trim(), `${name} has no title`);
      assert.ok(['reads', 'adds', 'changes', 'removes'].includes(fn.meta.effect.does), `${name} says no effect`);
      for (const example of fn.meta.examples ?? [])
        assert.equal(wrongArgs(fn.parameters, example), undefined, `${name}: ${JSON.stringify(example)}`);
    }
});

test('the bounds a parameter tells are bounds a number or a list can have', () => {
  for (const [, form] of agentForms())
    for (const one of form.functions)
      for (const [key, parameter] of Object.entries(one.parameters.properties)) {
        const name = `${form.name}_${one.name}.${key}`;
        if (parameter.minimum !== undefined || parameter.maximum !== undefined)
          assert.ok(parameter.type === 'number' || parameter.type === 'integer', `${name} is no number`);
        if (parameter.minItems !== undefined || parameter.maxItems !== undefined)
          assert.equal(parameter.type, 'array', `${name} is no list`);
        if (parameter.minimum !== undefined && parameter.maximum !== undefined)
          assert.ok(parameter.minimum <= parameter.maximum, name);
      }
});

test('a function added without what it tells the agent, or told of without being there, is refused', () => {
  const one = {
    name: 'add_thing',
    description: 'Adds a thing.',
    parameters: { type: 'object' as const, properties: {} },
    run: () => ({ said: 'Added.' }),
  };
  assert.throws(() => withMeta([one], {}), /add_thing tells nothing/);
  assert.throws(
    () =>
      withMeta([one], {
        add_thing: { title: 'Add', effect: { does: 'adds' } },
        other: { title: 'O', effect: { does: 'reads' } },
      }),
    /there is no other/,
  );
  assert.deepEqual(withMeta([one], { add_thing: { title: 'Add a thing', effect: { does: 'adds' } } })[0]!.meta, {
    title: 'Add a thing',
    effect: { does: 'adds' },
  });
});

test('a model is told what calling a function does, when to use it and examples in its description', () => {
  assert.equal(toldOf('Lists them.', {}), 'Lists them.');
  assert.equal(toldOf('Lists them.', { effect: { does: 'reads' } }), 'Lists them. It only reads: it changes nothing.');
  assert.equal(
    toldOf(
      'Moves things.',
      { effect: { does: 'changes', repeatable: false }, when: 'By a distance.', examples: [{ dx: 1 }] },
      true,
    ),
    'Moves things. By a distance. It changes what is there. Examples of its arguments, besides item: {"dx":1}.',
  );
  assert.match(toldOf('Takes it away.', { effect: { does: 'removes' } }), /call it only where that is what was asked/);
});

test('MCP’s tool annotations follow from what calling a function does', () => {
  assert.deepEqual(annotationsOf({ does: 'reads' }), {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  });
  assert.deepEqual(annotationsOf({ does: 'adds' }), {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  });
  assert.deepEqual(annotationsOf({ does: 'changes', repeatable: false }).idempotentHint, false);
  assert.deepEqual(annotationsOf({ does: 'removes' }), {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: true,
    openWorldHint: false,
  });
});
