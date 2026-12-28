/* An OWL ontology kept as Turtle: the reader and the writer (format/), which rewrites only the statements a change
   touches; the OWL 2 model read from it and said in Manchester syntax (model/); what the service finds wrong in it
   (service/checks), what it offers the agent (service/agent) and Link (service/items); and the Properties (client/). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { iri, literal, RDF_TYPE } from '../format/turtle';
import { readTurtle } from '../format/read-turtle';
import { rewritten, turtleText } from '../format/write';
import { ontologyOfText, SUB_CLASS } from '../format/owl';
import { entitiesOf, parentsOf, characteristicsOf, shownName } from '../format/ontology-parts';
import { said } from '../format/manchester';
import { addEntity, edited, renameEntity } from '../format/entities';
import { addRestriction, removeTriple, setItemId, setLinked } from '../format/edit';
import { checks } from '../service/checks/checks';
import { agent } from '../service/agent/agent';
import { items } from '../service/items/items';
import { newExampleFile } from '../disk/starter';
import { renamedTo } from '../client/properties';
import { edgeOf, graphOf, partsOfEdge, tripleOfEdge, NODE } from '../client/layout';
import type { Finding } from '../../../../../core/platform/service/statement';
import { present } from '../../../../../core/platform/present';

const found = async (text: string) => (await checks({ text })) as readonly Finding[];
const NS = 'http://example.org/grid#';

const GRID = `@prefix : <${NS}> .
@prefix owl: <http://www.w3.org/2002/07/owl#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
# the ontology
<http://example.org/grid> a owl:Ontology ; rdfs:label "Grid"@en .

# a pump
:Pump a owl:Class ;
    rdfs:subClassOf :Asset , [ a owl:Restriction ; owl:onProperty :feeds ; owl:someValuesFrom :Line ] .

:Asset a owl:Class . # trailing
:Line a owl:Class .
:feeds a owl:ObjectProperty .
[] a owl:AllDisjointClasses ; owl:members ( :Pump :Line ) .
`;

test('Turtle is read with its prefixes, blank nodes, collections and literals, and a fault says where it is', () => {
  const read = readTurtle(GRID);
  assert.equal(read.fault, undefined);
  assert.equal(read.prefixes[''], NS);
  assert.ok(read.triples.some(one => one.s.t === 'iri' && one.s.v === `${NS}Pump` && one.o.t === 'blank'));
  const literals = readTurtle(`<a:x> <a:p> 1, 2.5, -3e4, true, """two\nlines""", 'single'@nl-BE .`);
  assert.deepEqual(
    literals.triples.map(one => (one.o.t === 'literal' ? [one.o.v, one.o.lang ?? one.o.dt ?? ''] : [])),
    [
      ['1', 'http://www.w3.org/2001/XMLSchema#integer'],
      ['2.5', 'http://www.w3.org/2001/XMLSchema#decimal'],
      ['-3e4', 'http://www.w3.org/2001/XMLSchema#double'],
      ['true', 'http://www.w3.org/2001/XMLSchema#boolean'],
      ['two\nlines', 'http://www.w3.org/2001/XMLSchema#string'],
      ['single', 'nl-be'],
    ].map(([value, kind]) => [value, kind === 'http://www.w3.org/2001/XMLSchema#string' ? '' : kind]),
  );
  const broken = readTurtle('@prefix : <x#> .\n:a :b :c ;\n :d "x\n" .');
  assert.ok(broken.fault);
  assert.equal(broken.fault.line, 3);
});

test('a text whose triples are unchanged is written back as it was, and a change rewrites only what it touches', () => {
  const read = readTurtle(GRID);
  assert.equal(rewritten(GRID, read, read.triples), GRID);
  const changed = read.triples
    .filter(one => !(one.s.t === 'iri' && one.s.v === `${NS}Asset`))
    .concat([{ s: iri(`${NS}Line`), p: 'http://www.w3.org/2000/01/rdf-schema#comment', o: literal('A line') }]);
  const text = rewritten(GRID, read, changed);
  assert.ok(text.includes('# a pump\n:Pump a owl:Class ;'), 'the comment and statement of an untouched subject stay');
  assert.ok(!text.includes(':Asset a owl:Class .'));
  assert.match(text, /:Line a owl:Class ;\s+rdfs:comment "A line" \./);
  assert.equal(readTurtle(text).triples.length, changed.length);
  assert.equal(readTurtle(turtleText(read.prefixes, read.triples)).triples.length, read.triples.length);
});

test('a renamed entity keeps its place in the file', () => {
  const text = edited(GRID, editing => {
    renameEntity(editing, `${NS}Asset`, `${NS}Equipment`);
  });
  assert.ok(text.indexOf(':Equipment a owl:Class') < text.indexOf(':Line a owl:Class'));
  assert.ok(text.includes('rdfs:subClassOf :Equipment'));
});

test('the model reads OWL 2 entities, hierarchies and class expressions, said in Manchester syntax', () => {
  const ontology = ontologyOfText(GRID);
  assert.deepEqual(
    entitiesOf(ontology, 'class').map(one => shownName(ontology, one.iri)),
    ['Asset', 'Line', 'Pump'],
  );
  assert.deepEqual(parentsOf(ontology, `${NS}Pump`, 'class'), [`${NS}Asset`]);
  const restriction = present(
    ontology.triples.find(
      one => one.p === SUB_CLASS && one.s.t === 'iri' && one.s.v === `${NS}Pump` && one.o.t === 'blank',
    ),
    'ontology.triples.find( one => one.p === SUB_CLASS && one....',
  );
  assert.equal(said(ontology, restriction.o), 'feeds some Line');
  const more = edited(GRID, editing => {
    addRestriction(editing, `${NS}Line`, {
      property: `${NS}feeds`,
      quantifier: 'min',
      count: 2,
      filler: iri(`${NS}Pump`),
      equivalent: false,
    });
    addEntity(editing, 'class', 'Power transformer', { parent: `${NS}Asset` });
  });
  const after = ontologyOfText(more);
  const line = present(
    after.triples.find(one => one.p === SUB_CLASS && one.s.t === 'iri' && one.s.v === `${NS}Line`),
    'after.triples.find(one => one.p === SUB_CLASS && one.s.t ...',
  );
  assert.equal(said(after, line.o), 'feeds min 2 Pump');
  assert.equal(shownName(after, `${NS}PowerTransformer`), 'Power transformer');
});

test('a new ontology reads without findings, and the checks say what does not hold where it is', async () => {
  assert.deepEqual(await found(newExampleFile('Grid')), []);
  const broken = await found('@prefix : <x#> .\n:a :b');
  assert.equal(broken[0]?.severity, 'error');
  const wrong = await found(`${newExampleFile('Grid')}\n:ada :worksFor "Acme" .\n:x a :Undeclared .\n`);
  assert.ok(
    wrong.some(
      one => one.message.includes('worksFor') && one.severity === 'warning' && present(one.line, 'one.line') > 1,
    ),
  );
  assert.ok(wrong.some(one => one.message.includes('Undeclared') && one.severity === 'warning'));
});

test('the agent adds, relates, restricts, renames and removes entities, with its arguments checked', () => {
  let text = newExampleFile('Grid model');
  const run = (name: string, args: Record<string, unknown>): string => {
    const one = agent.functions.find(fn => fn.name === name);
    assert.ok(one, name);
    const result = one.run(text, args) as { document?: string; said: string };
    if (result.document !== undefined) {
      text = result.document;
    }
    return result.said;
  };
  run('add_entity', { sort: 'class', name: 'Employee', parent: 'Person' });
  run('add_entity', { sort: 'individual', name: 'Ada', parent: 'Person' });
  run('add_entity', { sort: 'individual', name: 'Acme', parent: 'Organisation' });
  run('add_assertion', { individual: 'Ada', property: 'worksFor', value: 'Acme' });
  run('add_restriction', {
    class: 'Employee',
    property: 'worksFor',
    quantifier: 'min',
    count: 1,
    filler: 'Organisation',
  });
  run('set_characteristics', { property: 'worksFor', characteristics: ['asymmetric'] });
  run('rename_entity', { entity: 'Organisation', name: 'Company' });
  const ontology = ontologyOfText(text);
  const base = 'http://example.org/grid-model#';
  assert.deepEqual(parentsOf(ontology, `${base}Employee`, 'class'), [`${base}Person`]);
  assert.deepEqual(characteristicsOf(ontology, `${base}worksFor`), ['Asymmetric']);
  assert.ok(ontology.entities.has(`${base}Company`) && !ontology.entities.has(`${base}Organisation`));
  assert.ok(
    ontology.triples.some(
      one =>
        one.s.t === 'iri' &&
        one.s.v === `${base}Acme` &&
        one.p === RDF_TYPE &&
        one.o.t === 'iri' &&
        one.o.v === `${base}Company`,
    ),
  );
  assert.match(present(agent.describe, 'agent.describe')(text), /Employee/);
  assert.throws(() => run('add_entity', { sort: 'colour', name: 'Red' }));
  run('remove_entity', { entity: 'Company' });
  assert.ok(!ontologyOfText(text).entities.has(`${base}Company`));
});

test('Link lists each entity once, and an update gives it the id and name as annotations of its own', () => {
  const text = newExampleFile('Grid');
  const listed = items.items(items.read(text));
  assert.ok(listed.some(one => one.name === 'Person' && one.key.startsWith('@')));
  const person = present(
    listed.find(one => one.name === 'Person'),
    "listed.find(one => one.name === 'Person')",
  );
  const updated = present(items.update, 'items.update')(items.read(text), {
    key: person.key,
    newId: 'abc123defg',
    name: 'Human',
  }) as string;
  const ontology = ontologyOfText(updated);
  const entity = [...ontology.entities.values()].find(one => one.id === 'abc123defg');
  assert.ok(entity);
  assert.equal(shownName(ontology, entity.iri), 'Human');
  assert.equal(
    edited(updated, editing => {
      setItemId(editing, entity.iri, 'abc123defg');
    }),
    updated,
    'the same id is no change',
  );
});

test('a name typed in the Properties stays in the namespace of the entity, and an IRI is taken as it is', () => {
  assert.equal(renamedTo(`${NS}Pump`, 'water pump'), `${NS}waterPump`);
  assert.equal(renamedTo(`${NS}Pump`, 'https://example.org/other#Pump'), 'https://example.org/other#Pump');
  assert.throws(() => renamedTo(`${NS}Pump`, '***'));
});

test('the Diagram lays the classes out as a tree from left to right, with the individuals right of their class and the arrows between them', () => {
  const text = `${GRID}
:feeds rdfs:domain :Pump ; rdfs:range :Line .
:p1 a owl:NamedIndividual , :Pump ; :feeds :l1 .
:l1 a owl:NamedIndividual , :Line .
`;
  const ontology = ontologyOfText(text);
  const graph = graphOf(ontology, true);
  const at = (value: string) =>
    present(
      graph.nodes.find(one => one.value === `${NS}${value}`),
      'graph.nodes.find(one => one.value === `${NS}${value}`)',
    );
  assert.deepEqual(graph.nodes.map(one => one.value.slice(NS.length)).sort(), ['Asset', 'Line', 'Pump', 'l1', 'p1']);
  assert.ok(at('Pump').x > at('Asset').x, 'a subclass is right of its class');
  assert.ok(at('p1').x > at('Pump').x && at('l1').x > at('Line').x, 'an individual is right of its class');
  assert.ok(graph.width >= at('p1').x + NODE.width);
  const kinds = graph.edges.map(one => `${one.kind} ${one.from.slice(NS.length)} ${one.to.slice(NS.length)}`).sort();
  assert.deepEqual(kinds, ['assertion p1 l1', 'property Pump Line', 'sub Pump Asset', 'type l1 Line', 'type p1 Pump']);
  assert.equal(graph.edges.find(one => one.kind === 'assertion')?.label, 'feeds');
  /* without the individuals, or without the object properties, those are left out */
  assert.deepEqual(
    graphOf(ontology, false).nodes.map(one => one.sort),
    ['class', 'class', 'class'],
  );
  assert.deepEqual(
    graphOf(ontology, true, false)
      .edges.map(one => one.kind)
      .sort(),
    ['sub', 'type', 'type'],
  );
});

test('an arrow of the Diagram is a triple: drawn, it is added, and deleted, it is taken away', () => {
  const element = edgeOf(`${NS}Line`, SUB_CLASS, `${NS}Asset`);
  assert.ok(!element.includes(' '), 'a selection of several elements is said with spaces between them');
  assert.deepEqual(partsOfEdge(element), [`${NS}Line`, SUB_CLASS, `${NS}Asset`]);
  assert.equal(partsOfEdge('c.x'), undefined);
  const drawn = edited(GRID, editing => {
    setLinked(editing, `${NS}Line`, SUB_CLASS, `${NS}Asset`, true);
  });
  assert.deepEqual(parentsOf(ontologyOfText(drawn), `${NS}Line`, 'class'), [`${NS}Asset`]);
  assert.ok(graphOf(ontologyOfText(drawn), true).edges.some(one => one.element === element));
  const deleted = edited(drawn, editing => {
    removeTriple(editing, present(tripleOfEdge(element), 'tripleOfEdge(element)'));
  });
  assert.equal(deleted, GRID);
});
