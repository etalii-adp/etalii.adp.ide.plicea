/* What every function a tool offers the agent tells it beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta; an experiment): a title, what calling it does, and examples that are
   arguments it takes; and how that reaches a model (its description) and a coding agent (MCP's title and tool
   annotations). None of it changes what a function does; the bounds a parameter tells are held, with the rest of it, by wrongArgs. */
import { present } from '../../src/core/platform/present';
import { functionsOf } from '../../src/core/platform/kind';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AgentParameters } from '../../src/core/platform/service/agent';
import { withMeta } from '../../src/core/platform/service/agent-kit';
import { agentForms } from '../../src/core/loader/service/agents';
import { userTools } from '../../src/core/loader/set';
import { annotationsOf, toldOf } from '../../src/core/service/workspace/agent/tools/agent-tools';
import type { AgentParameter } from '../../src/core/platform/service/agent';
import { wrongArgs } from '../../src/core/service/workspace/agent/tools';

const withItem = (parameters: AgentParameters): AgentParameters => ({
  type: 'object',
  properties: { item: { type: 'string', description: 'The id.' }, ...parameters.properties },
  required: ['item', ...(parameters.required ?? [])],
});

test('every function a tool offers the agent has a title, says what calling it does, and its examples are arguments it takes', () => {
  const forms = agentForms();
  assert.ok(forms.length > 0);
  for (const [, form] of forms) {
    for (const one of form.functions) {
      const name = `${form.name}_${one.name}`;
      assert.ok(one.meta, `${name} tells the agent nothing beside its description`);
      assert.ok(one.meta.title.trim(), `${name} has no title`);
      assert.ok(['reads', 'adds', 'changes', 'removes'].includes(one.meta.effect.does), `${name} says no effect`);
      if (one.name.startsWith('remove_')) {
        assert.equal(one.meta.effect.does, 'removes', `${name} takes away`);
      }
      for (const example of one.meta.examples ?? []) {
        assert.equal(
          wrongArgs(withItem(one.parameters), { item: 'x', ...example }),
          undefined,
          `${name}: ${JSON.stringify(example)}`,
        );
      }
    }
  }
});

const functionsOfAdded = (type: string): string => {
  const added = userTools().added?.[type];
  return added ? functionsOf(added) : type;
};

test('every function a tool without a kind offers the agent has a title, an effect, and examples that are arguments it takes', () => {
  const named = userTools().functions ?? [];
  assert.ok(
    named.some(one => functionsOf(one.named) === 'overpass'),
    'OSM Overpass offers its query',
  );
  for (const one of named) {
    for (const fn of one.functions) {
      const name = `${functionsOf(one.named)}_${fn.name}`;
      assert.ok(/^[A-Za-z0-9_]+$/.test(name), `${name} is no name an API takes`);
      assert.ok(fn.meta.title.trim(), `${name} has no title`);
      assert.ok(['reads', 'adds', 'changes', 'removes'].includes(fn.meta.effect.does), `${name} says no effect`);
      for (const example of fn.meta.examples ?? []) {
        assert.equal(wrongArgs(fn.parameters, example), undefined, `${name}: ${JSON.stringify(example)}`);
      }
    }
  }
});

test("every call of a tool's service the agent may make has a name an API takes, a title, an effect, and examples that are arguments it takes", () => {
  const offered = Object.entries(userTools().calls ?? {}).flatMap(([type, calls]) => {
    /* a tool without a kind that a person adds to an item is called by its own name */
    const family = agentForms().find(([one]) => one === type)?.[1].name ?? functionsOfAdded(type);
    return Object.entries(calls).flatMap(([name, one]) =>
      one.agent ? [{ name: `${one.agent.family ?? family}_${name}`, one }] : [],
    );
  });
  const names = offered.map(({ name }) => name);
  for (const expected of [
    'dotnet_project_build',
    'dotnet_project_test',
    'dotnet_project_run_program',
    'dotnet_project_debug_start',
    'dotnet_project_debug_variables',
    'dotnet_solution_build',
    'dotnet_solution_debug_start',
    'dotnet_solution_discover',
    'dotnet_packages_search',
    'dotnet_packages_restore',
    'nodejs_project_test',
    'nodejs_project_debug_start',
    'nodejs_solution_debug_start',
    'rust_solution_build',
    'rust_solution_test',
    'rust_project_check',
    'rust_project_run_program',
    'typescript_component_check',
    'typescript_component_build',
    'typescript_component_install',
    'rest_client_last',
    'websocket_client_open',
    'tcp_client_say',
    'udp_client_heard',
    'claude_project_send',
    'claude_project_usage',
    'sonar_run',
    'sonar_findings',
    'githistory_summary',
  ]) {
    assert.ok(names.includes(expected), `${expected} is offered`);
  }
  for (const { name, one } of offered) {
    const agent = one.agent;
    assert.ok(agent && /^[A-Za-z0-9_]+$/.test(name), `${name} is no name an API takes`);
    assert.ok(agent.meta.title.trim(), `${name} has no title`);
    assert.ok(['reads', 'adds', 'changes', 'removes'].includes(agent.meta.effect.does), `${name} says no effect`);
    for (const example of agent.meta.examples ?? []) {
      assert.equal(
        wrongArgs(withItem(one.arguments), { item: 'x', ...example }),
        undefined,
        `${name}: ${JSON.stringify(example)}`,
      );
    }
  }
});

test('the bounds a parameter tells are bounds a number or a list can have', () => {
  for (const [, form] of agentForms()) {
    for (const one of form.functions) {
      for (const [key, parameter] of Object.entries(one.parameters.properties)) {
        const name = `${form.name}_${one.name}.${key}`;
        if (parameter.minimum !== undefined || parameter.maximum !== undefined) {
          assert.ok(parameter.type === 'number' || parameter.type === 'integer', `${name} is no number`);
        }
        if (parameter.minItems !== undefined || parameter.maxItems !== undefined) {
          assert.equal(parameter.type, 'array', `${name} is no list`);
        }
        if (parameter.minimum !== undefined && parameter.maximum !== undefined) {
          assert.ok(parameter.minimum <= parameter.maximum, name);
        }
      }
    }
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
  assert.deepEqual(
    present(
      withMeta([one], { add_thing: { title: 'Add a thing', effect: { does: 'adds' } } })[0],
      'the one asked of withMeta',
    ).meta,
    {
      title: 'Add a thing',
      effect: { does: 'adds' },
    },
  );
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

/* One vocabulary for every function (docs/tools.md, The agent's words), so that what the agent learned of one tool
   holds for the next. */
const DOES_TO_A_PART = new Set(
  'add change copy delete duplicate fold group move place remove rename resize set transpose turn unfold ungroup'.split(
    ' ',
  ),
);
/* every argument a function takes, also those of an object or of the entries of a list */
const argumentsOf = (parameter: Pick<AgentParameter, 'properties' | 'items'>): string[] => [
  ...Object.entries(parameter.properties ?? {}).flatMap(([name, one]) => [name, ...argumentsOf(one)]),
  ...(parameter.items ? argumentsOf(parameter.items) : []),
];

test('the functions on a document speak one vocabulary: a verb with what it is done to, and arguments in words with _ between them', () => {
  for (const [, form] of agentForms()) {
    for (const one of form.functions) {
      const name = `${form.name}_${one.name}`;
      assert.match(name, /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/, `${name} is not in words with _ between them`);
      assert.ok(!DOES_TO_A_PART.has(one.name), `${name} does not say what it is done to, as ${name}_element`);
      /* a function of a document is given its item as an argument of that name */
      assert.ok(!('item' in one.parameters.properties), `${name} names a parameter "item", as the document's own is`);
      for (const argument of argumentsOf(one.parameters)) {
        assert.match(argument, /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/, `${argument} of ${name} is not in words with _`);
        assert.doesNotMatch(argument, /color/, `${argument} of ${name} says color, where every other says colour`);
      }
      const [first = ''] = Object.keys(one.parameters.properties);
      assert.doesNotMatch(first, /^(?:id|ids|key|keys)$/, `${name} names an element by "${first}", not by what it is`);
    }
  }
});

/* The verbs every tool uses alike, and what a function that begins with one does (docs/naming.md). */
const DOES: Readonly<Record<string, string>> = {
  ...{ read: 'reads', list: 'reads', find: 'reads' },
  ...{ add: 'adds', remove: 'removes' },
  ...{ set: 'changes', change: 'changes', move: 'changes', rename: 'changes' },
};
/* another word for one of those verbs, and the verb the functions say */
const SAID_AS: Readonly<Record<string, string>> = {
  ...{ update: 'change', edit: 'change', modify: 'change' },
  ...{ get: 'read', show: 'read', fetch: 'read', search: 'find', lookup: 'find' },
  ...{ create: 'add', new: 'add', insert: 'add', delete: 'remove', copy: 'duplicate' },
};

test('the verb of a function is the one every tool says, and does what that verb says', () => {
  const found: string[] = [];
  for (const [, form] of agentForms()) {
    for (const one of form.functions) {
      const verb = present(one.name.split('_')[0], 'verb');
      const does = present(one.meta, 'meta').effect.does;
      if (SAID_AS[verb]) {
        found.push(`${form.name}_${one.name}: the functions say ${SAID_AS[verb]}_, not ${verb}_ (docs/naming.md)`);
      } else if (DOES[verb] && DOES[verb] !== does) {
        found.push(
          `${form.name}_${one.name}: a function that begins with ${verb}_ ${DOES[verb]}, and this one ${does}`,
        );
      }
    }
  }
  assert.deepEqual(found, []);
});
