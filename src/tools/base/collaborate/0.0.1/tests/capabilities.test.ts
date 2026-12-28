/* What a person can do with an item, the agent and a guest of a collaboration can do as well, and the other way round:
   for every kind there is, what its folder says of its file (files, shownFromText), of the agent (service/agent) and of
   sharing (service/collaborate) agrees. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toolTags } from '../../../../../core/loader/set';
import { agentForms } from '../../../../../core/loader/service/agents';
import { catalogue } from '../../../../../core/service/catalogue';
import { realCatalogue } from '../../../../../core/service/workspace/stores/catalogue';
import { sharedKinds } from '../service/forms';

const kinds = catalogue().kinds;
/* the folder a kind is of, as its tag is kept by */
const folderOf = (type: string): string => type.replace(/^adp\/|@.*$/g, '');
const isShowcase = (type: string): boolean => toolTags()[folderOf(type)] === 'showcase';

test('a tool that opens in a form of its own opens in it in every project, or says that it is a showcase', () => {
  const real = new Map(realCatalogue().kinds.map(kind => [kind.name, kind.tool]));
  for (const kind of kinds) {
    if (kind.storedInside || !kind.tool || isShowcase(kind.type)) {
      continue;
    }
    assert.equal(
      real.get(kind.name),
      kind.tool,
      `${kind.type} opens as text in a project: say files: true in its tool.ts, or tag it showcase`,
    );
  }
});

test('a kind whose tool writes its file is shared in a collaboration, and one that is shared is written', () => {
  const shared = new Set(sharedKinds());
  for (const kind of kinds) {
    if (!kind.tool) {
      continue;
    }
    assert.equal(
      shared.has(kind.name),
      kind.files,
      kind.files
        ? `${kind.type} is not shared: say how in its service/collaborate`
        : `${kind.type} is shared with guests, and nobody can change it in a project: say files: true in its tool.ts`,
    );
  }
});

test('the agent changes no document that a person is only shown', () => {
  for (const [type, form] of agentForms()) {
    const kind = kinds.find(one => folderOf(one.type) === folderOf(type));
    if (!kind?.tool || kind.files || isShowcase(kind.type)) {
      continue;
    }
    const changes = form.functions.filter(one => one.meta?.effect.does !== 'reads').map(one => one.name);
    assert.deepEqual(changes, [], `${type} is changed by the agent, and shown to a person`);
  }
});
