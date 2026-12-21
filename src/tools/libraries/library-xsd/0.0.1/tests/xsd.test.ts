/* XML checked against a set of schema files and for being well-formed (etalii.adp spec 117, FR-010,
   contracts/library-xsd.md): a valid text has no finding, what a schema refuses is an error at its line, a text that
   is not well-formed says where it stops being so, and a set whose schema cannot be read is one finding, never a
   thrown error. The schema's include resolves within the set alone. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkXml, wellFormed, type SchemaSet } from '../public';
import { present } from '../../../../../core/platform/present';

const SET: SchemaSet = {
  id: 'test/list@1.0.0',
  entry: 'list.xsd',
  files: {
    'list.xsd': `<?xml version="1.0"?>
<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema" targetNamespace="urn:test:list" xmlns="urn:test:list" elementFormDefault="qualified">
  <xs:include schemaLocation="types.xsd"/>
  <xs:element name="list">
    <xs:complexType><xs:sequence><xs:element name="item" type="Item" maxOccurs="unbounded"/></xs:sequence></xs:complexType>
  </xs:element>
</xs:schema>`,
    'types.xsd': `<?xml version="1.0"?>
<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema" targetNamespace="urn:test:list" xmlns="urn:test:list" elementFormDefault="qualified">
  <xs:complexType name="Item"><xs:attribute name="count" type="xs:positiveInteger" use="required"/></xs:complexType>
</xs:schema>`,
  },
};

test('a text a set of schemas allows has no finding, and what it refuses is an error at its line', async () => {
  assert.deepEqual(await checkXml('<list xmlns="urn:test:list">\n  <item count="2"/>\n</list>\n', SET), []);
  const found = await checkXml(
    '<list xmlns="urn:test:list">\n  <item count="2"/>\n  <item count="-1"/>\n  <other/>\n</list>\n',
    SET,
  );
  assert.deepEqual(
    found.map(one => [one.severity, one.kind, one.line]),
    [
      ['error', 'schema', 3],
      ['error', 'schema', 4],
    ],
  );
  assert.match(present(found[0], 'found[0]').message, /count/);
  assert.match(present(found[1], 'found[1]').message, /Element 'other': This element is not expected/);
});

test('a text that is not well-formed says where, with or without a set', async () => {
  const text = '<list xmlns="urn:test:list">\n  <item count="2">\n</list>\n';
  for (const found of [await checkXml(text, SET), await wellFormed(text)]) {
    assert.equal(found[0]?.kind, 'well-formed');
    assert.equal(found[0]?.line, 3);
    assert.ok(present(found[0], 'found[0]').column > 0);
  }
  assert.deepEqual(await wellFormed('<a/>'), []);
});

test('a set whose schema cannot be read is one finding that names its file', async () => {
  const broken: SchemaSet = { ...SET, id: 'test/broken@1.0.0', files: { ...SET.files, 'types.xsd': '<xs:schema' } };
  const found = await checkXml('<list xmlns="urn:test:list"/>', broken);
  assert.equal(found.length, 1);
  assert.equal(found[0]?.kind, 'schema');
  assert.match(present(found[0], 'found[0]').message, /test\/broken@1\.0\.0 cannot be read/);
});
