/* What the Properties show of an OWL ontology and change of it, as Protégé's entity views have it: of an entity its
   sort, its IRI (which renames it everywhere), its label and comment, and what it is under (superclasses, superproperties,
   types); of a class the classes it is disjoint with; of a property its characteristics, domains, ranges and inverse;
   and its removal. Of the ontology itself its IRI, version IRI, label and comment. A change the ontology cannot take
   is said in the Problems, and nothing is written. Class expressions are added and taken away in the designer. */
import {
  removes,
  typed,
  type Choice,
  type PropGroup,
  type PropMany,
  type PropRow,
  type PropSheet,
  type Sheets,
} from '../../../../../core/client/portal/tool/kit';
import { iri, RDF_TYPE, type Term } from '../format/turtle';
import {
  BUILT_IN_DATATYPES,
  CHARACTERISTICS,
  COMMENT,
  DISJOINT_WITH,
  DOMAIN,
  INVERSE_OF,
  LABEL,
  RANGE,
  SORT_NAMES,
  SUB_CLASS,
  type EntitySort,
  type Ontology,
} from '../format/owl';
import {
  PARENT_OF,
  characteristicsOf,
  entitiesOf,
  namedOf,
  objectsOf,
  shortName,
  shownName,
  typesOf,
} from '../format/ontology-parts';
import { headerSubject, removeTriple, setCharacteristic, setHeader, setLinked } from '../format/edit';
import { localOf, removeEntity, renameEntity, setAnnotation, type Editing } from '../format/entities';
import { HEADER, COLOUR_OF, elementOf, entityOf, ontologyOfItem, type OwlBox } from './shared';
import { remade } from './operations';
import { partsOfEdge, tripleOfEdge } from './layout';
import { present, nonEmpty } from '../../../../../core/platform/present';

/* the literal of an annotation in English, else in no language, else the first */
function annotationOf(ontology: Ontology, subject: Term | undefined, property: string): string {
  if (!subject) {
    return '';
  }
  const values = objectsOf(ontology, subject, property).filter(one => one.t === 'literal');
  const found = values.find(one => one.lang === 'en') ?? values.find(one => !one.lang) ?? values[0];
  return found?.t === 'literal' ? found.v : '';
}

/* the entities of sorts as a list offers them, and built-in datatypes where asked */
const choicesOf = (ontology: Ontology, sorts: readonly EntitySort[], datatypes = false): Choice[] => [
  ...(datatypes ? BUILT_IN_DATATYPES.map((one): Choice => [one, shortName(ontology, one)]) : []),
  ...sorts.flatMap(sort => entitiesOf(ontology, sort).map((one): Choice => [one.iri, shownName(ontology, one.iri)])),
];

/** The IRI a name typed for an entity makes: an IRI as it is, else the local name in the namespace the entity is in. */
export function renamedTo(value: string, typedName: string): string {
  const text = typedName.trim().replace(/^<(.*)>$/, '$1');
  if (/^(https?|urn|file):\S+$/.test(text)) {
    return text;
  }
  const local = localOf(text);
  if (!local) {
    throw new Error(`"${typedName}" makes no name of an entity: use letters or digits.`);
  }
  return (/^(.*[#/])[^#/]*$/.exec(value)?.[1] ?? '') + local;
}

/* The property sheet of a class, property or individual of an ontology, or nothing where the element is none of
   them. */
export function owlSheet(box: OwlBox, element: string, sheets: Sheets<OwlBox>): PropSheet | null {
  const { change, locked, host, item } = sheets;
  const { ontology, stale } = ontologyOfItem(item, box.text);
  const frozen = locked || !!stale;
  const edit = (make: (editing: Editing) => void, pick?: string | (() => string)): void =>
    void change(doc => void remade(host, item, doc, make), pick);
  if (element === HEADER) {
    return headerSheet(ontology, frozen, edit);
  }
  if (element.startsWith('e.')) {
    return arrowSheet(ontology, element, frozen, edit);
  }
  const entity = entityOf(element);
  if (!entity || !ontology.entities.get(entity.value)?.sorts.has(entity.sort)) {
    return null;
  }
  const { sort, value } = entity;
  const subject = iri(value);
  /* a list of named things this one has by a predicate, each of which can be taken away and others added */
  const many = (predicate: string, options: readonly Choice[]): PropMany => {
    const now = namedOf(objectsOf(ontology, subject, predicate));
    return {
      many: now.map((one): Choice => [one, shownName(ontology, one)]),
      options: options.filter(([one]) => one !== value && !now.includes(one)),
      add: one => {
        edit(editing => {
          setLinked(editing, value, predicate, one, true);
        });
      },
      remove: one => {
        edit(editing => {
          setLinked(editing, value, predicate, one, false);
        });
      },
      lock: frozen,
    };
  };
  const groups: Array<PropGroup | ReturnType<typeof removes>> = [
    [
      SORT_NAMES[sort][0].replace(/^./, first => first.toUpperCase()),
      [
        [
          'Name',
          typed(
            shortName(ontology, value),
            name => {
              let to = value;
              edit(
                editing => {
                  renameEntity(editing, value, (to = renamedTo(value, name)));
                },
                () => elementOf(sort, to),
              );
            },
            frozen,
          ),
        ],
        ['IRI', value],
        [
          'Label',
          typed(
            annotationOf(ontology, subject, LABEL),
            text => {
              edit(editing => {
                setAnnotation(editing, subject, LABEL, text, 'en');
              });
            },
            frozen,
          ),
        ],
        [
          'Comment',
          typed(
            annotationOf(ontology, subject, COMMENT),
            text => {
              edit(editing => {
                setAnnotation(editing, subject, COMMENT, text, 'en');
              });
            },
            frozen,
            true,
          ),
        ],
      ],
    ],
    ...relationGroups(ontology, sort, value, frozen, many, edit),
    removes(
      `this ${SORT_NAMES[sort][0]}`,
      () => {
        edit(editing => {
          removeEntity(editing, value);
        }, '');
      },
      frozen,
    ),
  ];
  return {
    icon: 'graph',
    colour: COLOUR_OF[sort],
    title: shownName(ontology, value),
    subtitle: SORT_NAMES[sort][0],
    groups,
  };
}

/* what an entity is under and beside, by its sort */
function relationGroups(
  ontology: Ontology,
  sort: EntitySort,
  value: string,
  frozen: boolean,
  many: (predicate: string, options: readonly Choice[]) => PropMany,
  edit: (make: (editing: Editing) => void) => void,
): PropGroup[] {
  const classes = choicesOf(ontology, ['class']);
  const parent = PARENT_OF[sort];
  switch (sort) {
    case 'class':
      return [
        [
          'Class axioms',
          [
            ['SubClass Of', many(present(parent, 'parent'), classes)],
            ['Disjoint With', many(DISJOINT_WITH, classes)],
          ],
        ],
      ];
    case 'individual':
      return [['Individual', [['Types', typesMany(ontology, value, classes, frozen, edit)]]]];
    case 'datatype':
      return [];
    default: {
      const has = new Set(characteristicsOf(ontology, value));
      const characteristics = CHARACTERISTICS.filter(([, , sorts]) => sorts.includes(sort)).map(([name]): PropRow => [
        name,
        {
          field: has.has(name) ? 'true' : '',
          tick: true,
          lock: frozen,
          set: on => {
            edit(editing => {
              setCharacteristic(editing, value, name, !!on);
            });
          },
        },
      ]);
      const same = choicesOf(ontology, [sort]);
      const rows: PropRow[] = [['SubProperty Of', many(present(parent, 'parent'), same)]];
      if (sort !== 'annotationProperty') {
        rows.push(
          ['Domains', many(DOMAIN, classes)],
          ['Ranges', many(RANGE, sort === 'dataProperty' ? choicesOf(ontology, ['datatype'], true) : classes)],
        );
      }
      if (sort === 'objectProperty') {
        rows.push(['Inverse Of', many(INVERSE_OF, same)]);
      }
      return [
        ['Property', rows],
        ...(characteristics.length ? [['Characteristics', characteristics] as PropGroup] : []),
      ];
    }
  }
}

/* the classes an individual is of, which rdf:type says beside its declaration */
function typesMany(
  ontology: Ontology,
  value: string,
  classes: readonly Choice[],
  frozen: boolean,
  edit: (make: (editing: Editing) => void) => void,
): PropMany {
  const now = typesOf(ontology, value);
  return {
    many: now.map((one): Choice => [one, shownName(ontology, one)]),
    options: classes.filter(([one]) => !now.includes(one)),
    add: one => {
      edit(editing => {
        setLinked(editing, value, RDF_TYPE, one, true);
      });
    },
    remove: one => {
      edit(editing => {
        setLinked(editing, value, RDF_TYPE, one, false);
      });
    },
    lock: frozen,
  };
}

/* the ontology itself */
/* an arrow of the Diagram (graph.tsx): the triple it is, which can be taken away; nothing where it is gone */
function arrowSheet(
  ontology: Ontology,
  element: string,
  frozen: boolean,
  edit: (make: (editing: Editing) => void, pick?: string) => void,
): PropSheet | null {
  const parts = partsOfEdge(element);
  const key = tripleOfEdge(element);
  if (!parts || !key) {
    return null;
  }
  const [s, p, o] = parts;
  if (
    !ontology.triples.some(
      one => one.p === p && one.s.t === 'iri' && one.s.v === s && one.o.t === 'iri' && one.o.v === o,
    )
  ) {
    return null;
  }
  const says = p === SUB_CLASS ? 'Subclass of' : p === RDF_TYPE ? 'Individual of' : 'Object property assertion';
  return {
    icon: 'relation',
    title: `${shownName(ontology, s)} → ${shownName(ontology, o)}`,
    subtitle: says,
    groups: [
      [
        'Arrow',
        [
          ['From', shownName(ontology, s)],
          ['Says', p === SUB_CLASS ? 'rdfs:subClassOf' : p === RDF_TYPE ? 'rdf:type' : shownName(ontology, p)],
          ['To', shownName(ontology, o)],
        ],
      ],
      removes(
        'this arrow',
        () => {
          edit(editing => {
            removeTriple(editing, key);
          }, '');
        },
        frozen,
      ),
    ],
  };
}

function headerSheet(ontology: Ontology, frozen: boolean, edit: (make: (editing: Editing) => void) => void): PropSheet {
  const { header } = ontology;
  const annotate = (property: string) => (text: string) => {
    edit(editing => {
      setAnnotation(editing, headerSubject(editing), property, text, 'en');
    });
  };
  return {
    icon: 'graph',
    title: nonEmpty(annotationOf(ontology, header.subject, LABEL)) ?? nonEmpty(header.iri) ?? 'Ontology',
    subtitle: 'OWL 2 ontology',
    groups: [
      [
        'Ontology',
        [
          [
            'Ontology IRI',
            typed(
              header.iri ?? '',
              text => {
                edit(editing => {
                  setHeader(editing, { iri: text });
                });
              },
              frozen,
            ),
          ],
          [
            'Version IRI',
            typed(
              header.versionIri ?? '',
              text => {
                edit(editing => {
                  setHeader(editing, { versionIri: text });
                });
              },
              frozen,
            ),
          ],
          ['Label', typed(annotationOf(ontology, header.subject, LABEL), annotate(LABEL), frozen)],
          ['Comment', typed(annotationOf(ontology, header.subject, COMMENT), annotate(COMMENT), frozen, true)],
          ['Imports', header.imports.length ? header.imports.join(', ') : 'None'],
        ],
      ],
    ],
  };
}
