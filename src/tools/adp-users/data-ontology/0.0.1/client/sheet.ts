/* What the Properties say of what is chosen in an ontology model: an entity type with its attributes and relations, one
   attribute, or one relation, each part of it changed there. */
import {
  choice,
  removes,
  typed,
  type Choice,
  type DeepReadonly,
  type PropSheet,
  type PropRow,
  type Sheets,
} from '../../../../../core/client/portal/tool/kit';
import { nth, present } from '../../../../../core/platform/present';
import { ATTRIBUTE_TYPES, type OntologyDocument } from '../document';
import {
  addAttribute,
  attributeElement,
  attributesOf,
  moveAttribute,
  namedBy,
  NEW_RELATION,
  relate,
  relationElement,
  removeElements,
  setAttribute,
  setType,
  typeElement,
} from '../format/operations';

type Doc = DeepReadonly<OntologyDocument>;
type Of = Sheets<OntologyDocument>;

const removal = (what: string, element: string, after: string, { change, locked }: Of) =>
  removes(
    what,
    () =>
      void change(now => {
        removeElements(now, [element]);
      }, after),
    locked,
  );
/* the entity types as a list offers them */
const typesOf = (doc: Doc): Choice[] =>
  Object.entries(doc.entities).map(([id, type]) => [id, type.ext ? `${type.name} (${type.ext})` : type.name]);
const nameOf = (doc: Doc, id: string): string => doc.entities[id]?.name ?? '?';

/* the model an entity type is defined in: this one, or another of the project, which opens from here */
function definition(ext: string, id: string, { host, item, change, locked }: Of): PropRow[] {
  const others = host.hierarchy.ofTool('data-ontology').filter(other => other !== item);
  const names = [...new Set([...(ext ? [ext] : []), ...others.map(other => other.name)])];
  const there = others.find(other => other.name === ext);
  return [
    [
      'Defined in',
      choice(
        ext,
        [['', 'This model'], ...names.map((name): Choice => [name, name])],
        definedIn => {
          void change(now => {
            setType(now, id, { definedIn });
          }, typeElement(id));
        },
        locked,
      ),
    ],
    ...(there
      ? [
          [
            '',
            {
              action: `Open ${there.name}`,
              icon: 'graph',
              run: () => {
                host.shell.openNow(there);
              },
            },
          ] satisfies PropRow,
        ]
      : []),
  ];
}

/* one attribute: what it is called, its data type and whether it is required; those of an entity type of another model
   are changed there */
function attributeRows(doc: Doc, id: string, at: number, { change, locked }: Of): PropRow[] {
  const type = present(doc.entities[id], id);
  const attributes = attributesOf(type);
  const attribute = nth(attributes, at);
  const fixed = locked || !!type.ext;
  const set = (to: Parameters<typeof setAttribute>[3]): void =>
    void change(
      now => {
        setAttribute(now, id, at, to);
      },
      attributeElement(id, at),
    );
  const values = !(ATTRIBUTE_TYPES as readonly string[]).includes(attribute.type);
  return [
    [
      'Name',
      typed(
        attribute.name,
        name => {
          set({ name });
        },
        fixed,
      ),
    ],
    [
      'Data type',
      choice(
        attribute.type,
        [...(values ? [attribute.type] : []), ...ATTRIBUTE_TYPES],
        of => {
          set({ type: of });
        },
        fixed,
      ),
    ],
    [
      'Values',
      {
        ...typed(
          values ? attribute.type : '',
          of => {
            set({ type: of || 'text' });
          },
          fixed,
        ),
        hint: 'As 1 | 3, instead of a data type',
      },
    ],
    [
      'Required',
      {
        field: attribute.required ? 'true' : '',
        set: value => {
          set({ required: value === 'true' });
        },
        lock: fixed,
        tick: true,
      },
    ],
    [
      'Place',
      choice(
        String(at),
        attributes.map((_, place): Choice => [String(place), String(place + 1)]),
        to => {
          void change(
            now => {
              moveAttribute(now, id, at, Number(to));
            },
            attributeElement(id, Number(to)),
          );
        },
        fixed,
      ),
    ],
  ];
}

const attributeSheet = (doc: Doc, id: string, at: number, sheets: Of): PropSheet => {
  const type = present(doc.entities[id], id);
  return {
    icon: 'shapes',
    title: nth(attributesOf(type), at).name,
    subtitle: `Attribute of ${nameOf(doc, id)}`,
    groups: [
      ['Attribute', attributeRows(doc, id, at, sheets)],
      !type.ext && removal('attribute', attributeElement(id, at), typeElement(id), sheets),
    ],
  };
};

const relationSheet = (doc: Doc, at: number, sheets: Of): PropSheet => {
  const { change, locked } = sheets;
  const [from, to, label] = nth(doc.relations, at);
  const set = (...now: readonly [string, string, string]): void =>
    void change(model => {
      relate(model, ...now, at);
    }, relationElement(at));
  return {
    icon: 'relation',
    title: label || 'Relation',
    subtitle: `${nameOf(doc, from)} → ${nameOf(doc, to)}`,
    groups: [
      [
        'Relation',
        [
          [
            'Name',
            typed(
              label,
              name => {
                set(from, to, name);
              },
              locked,
            ),
          ],
          [
            'From',
            choice(
              from,
              typesOf(doc),
              id => {
                set(id, to, label);
              },
              locked,
            ),
          ],
          [
            'To',
            choice(
              to,
              typesOf(doc),
              id => {
                set(from, id, label);
              },
              locked,
            ),
          ],
        ],
      ],
      removal('relation', relationElement(at), '', sheets),
    ],
  };
};

/* an entity type: its name and where it is defined, its attributes and its relations, each of which the diagram chooses
   with a click to say more of it */
const typeSheet = (doc: Doc, id: string, sheets: Of): PropSheet => {
  const { change, locked } = sheets;
  const type = present(doc.entities[id], id);
  const own = typeElement(id);
  const related = (end: 0 | 1): PropRow[1] => ({
    many: doc.relations.flatMap((relation, at): Choice[] =>
      relation[end] === id ? [[String(at), `${relation[2] || 'relates'}: ${nameOf(doc, relation[end ? 0 : 1])}`]] : [],
    ),
    options: typesOf(doc),
    add: other => {
      let made: number | undefined;
      void change(
        now => {
          made = relate(now, ...(end ? ([other, id] as const) : ([id, other] as const)), NEW_RELATION);
        },
        () => (made === undefined ? own : relationElement(made)),
      );
    },
    remove: at =>
      void change(now => {
        removeElements(now, [relationElement(Number(at))]);
      }, own),
    lock: locked,
  });
  return {
    icon: 'shapes',
    title: type.name,
    subtitle: 'Entity type',
    groups: [
      [
        'Entity type',
        [
          [
            'Name',
            typed(
              type.name,
              name => {
                void change(now => {
                  setType(now, id, { name });
                }, own);
              },
              locked,
            ),
          ],
          ...definition(type.ext ?? '', id, sheets),
        ],
      ],
      [
        'Attributes',
        [
          [
            'Has',
            {
              many: attributesOf(type).map((one, at): Choice => [String(at), `${one.name}: ${one.type}`]),
              options: ATTRIBUTE_TYPES.map((of): Choice => [of, of]),
              add: of => {
                let at = 0;
                void change(
                  now => {
                    at = addAttribute(now, id, { type: of });
                  },
                  () => attributeElement(id, at),
                );
              },
              remove: at =>
                void change(now => {
                  removeElements(now, [attributeElement(id, Number(at))]);
                }, own),
              lock: locked || !!type.ext,
            },
          ],
        ],
      ],
      [
        'Relations',
        [
          ['Leads to', related(0)],
          ['Comes from', related(1)],
        ],
      ],
      removal('entity type', own, '', sheets),
    ],
  };
};

/** The sheet of an element of an ontology model. */
export function ontologySheet(doc: Doc, element: string, sheets: Of): PropSheet | null {
  const named = namedBy(doc, element);
  if (!named) {
    return null;
  }
  if (named.what === 'relation') {
    return relationSheet(doc, named.at, sheets);
  }
  return named.what === 'attribute'
    ? attributeSheet(doc, named.id, named.at, sheets)
    : typeSheet(doc, named.id, sheets);
}
