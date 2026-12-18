/* What the designer of an OWL ontology looks like, after Protégé: a row of tabs beside the breadcrumbs, one for the
   ontology itself and one for each sort of entity (classes, object properties, data properties, annotation
   properties, individuals, datatypes); on each tab the entities of its sort as a hierarchy or a list (rows.tsx), and
   beside it the description of the one marked, as Protégé's description view has it: its annotations, its
   superclasses and class expressions, equivalent and disjoint classes, the domains, ranges, characteristics and
   inverses of a property, and the types and property assertions of an individual. Each section adds what it holds with
   its + and takes a part away with its ×; a name in it leads to that entity. The ontology tab shows its IRI, version
   IRI, imports, annotations, prefixes and how many entities of each sort it has. While the text is no Turtle, what
   was read last stays shown, marked as out of date, with where the text breaks. */
import type { ComponentChildren, VNode } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  REVEAL,
  Sash,
  Search,
  Side,
  clamp,
  follow,
  type ToolHost,
  Tab,
  TabStrip,
  type Item,
  type Shown,
} from '../../../../core/client/common/tool/kit';
import { ico } from '../../../ide/ide-symbols/client/public';
import { iri, RDF_TYPE, type Term, type Triple, tripleKey, termKey } from '../format/turtle';
import {
  BUILT_IN_ANNOTATIONS,
  BUILT_IN_DATATYPES,
  CHARACTERISTICS,
  DIFFERENT_FROM,
  DISJOINT_WITH,
  DOMAIN,
  EQUIVALENT_CLASS,
  EQUIVALENT_PROPERTY,
  INVERSE_OF,
  OWL,
  PARENT_OF,
  RANGE,
  SAME_AS,
  SORTS,
  SORT_NAMES,
  SUB_CLASS,
  assertionsOf,
  characteristicsOf,
  entitiesOf,
  instancesOf,
  ownOf,
  shortName,
  shownName,
  typesOf,
  type EntitySort,
  type Ontology,
} from '../model/owl';
import { listOf, said } from '../model/manchester';

/* the classes a class is disjoint with by an owl:AllDisjointClasses of several, which its own section shows beside those
   it names itself; they are taken away in the text, where the whole list is */
function disjointGroupsOf(ontology: Ontology, value: string): string[] {
  const found = new Set<string>();
  for (const one of ontology.triples)
    if (one.p === RDF_TYPE && one.o.t === 'iri' && one.o.v === `${OWL}AllDisjointClasses`) {
      const members = ontology.triples.find(
        other => termKey(other.s) === termKey(one.s) && other.p === `${OWL}members`,
      );
      const named = members ? listOf(ontology, members.o).flatMap(term => (term.t === 'iri' ? [term.v] : [])) : [];
      if (named.includes(value)) for (const other of named) if (other !== value) found.add(other);
    }
  return [...found];
}
import {
  QUANTIFIERS,
  addAnnotation,
  addAssertion,
  addRestriction,
  removeTriple,
  setCharacteristic,
  setHeader,
  setLinked,
  valueFor,
  headerSubject,
  type Editing,
  type Quantifier,
} from '../model/edit';
import { EntityList } from './rows.tsx';
import { OwlGraph } from './graph.tsx';
import { COLOUR_OF, HEADER, elementOf, entityOf, ontologyOfItem, type OwlBox, type OwlTab } from './shared';
import { changed } from './operations';

const TABS: readonly (readonly [OwlTab, string])[] = [
  [HEADER, 'Ontology'],
  ...SORTS.map(sort => [sort, SORT_NAMES[sort][1]] as const),
];

/* a choice of a list: what is kept, and what it shows */
type Option = readonly [value: string, label: string];
/* a field of the row that adds to a section: a list to choose from, or a text, each of which may follow the values of
   the fields before it */
type Field =
  | { readonly options: readonly Option[] | ((values: readonly string[]) => readonly Option[]); readonly label: string }
  | { readonly text: string; readonly label: string; readonly when?: (values: readonly string[]) => boolean };

/* the entities of sorts, as a list chooses them */
const optionsOf = (ontology: Ontology, ...sorts: EntitySort[]): Option[] =>
  sorts.flatMap(sort => entitiesOf(ontology, sort).map((one): Option => [one.iri, shownName(ontology, one.iri)]));

/* The row that adds to a section, under its title once its + is pressed: its fields, and Add, which hands their values
   over and closes it; Escape closes it too. */
const Adder = ({
  fields,
  add,
  close,
}: {
  fields: readonly Field[];
  add: (values: readonly string[]) => void;
  close: () => void;
}): VNode => {
  const [values, set] = useState<string[]>(() => fields.map(field => ('options' in field ? '' : '')));
  const first = useRef<HTMLElement | null>(null);
  useEffect(() => first.current?.focus(), []);
  const listed = fields.map(field =>
    'options' in field ? (typeof field.options === 'function' ? field.options(values) : field.options) : [],
  );
  /* a list shows its first choice until one is chosen */
  const shown = values.map((value, index) => value || (listed[index]![0]?.[0] ?? ''));
  const setAt = (index: number, value: string): void =>
    set(values.map((one, at) => (at === index ? value : at > index && 'options' in fields[at]! ? '' : one)));
  const done = (): void => {
    add(shown);
    close();
  };
  return (
    <div
      class="owl-adder"
      onKeyDown={event => {
        if (event.key === 'Escape') close();
        if (event.key === 'Enter' && (event.target as HTMLElement).tagName === 'INPUT') done();
      }}
    >
      {fields.map((field, index) =>
        'options' in field ? (
          <select
            key={index}
            class="in"
            aria-label={field.label}
            ref={index === 0 ? element => void (first.current = element) : undefined}
            value={shown[index]}
            onChange={event => setAt(index, (event.target as HTMLSelectElement).value)}
          >
            {listed[index]!.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        ) : field.when && !field.when(shown) ? (
          ''
        ) : (
          <input
            key={index}
            class="in"
            aria-label={field.label}
            placeholder={field.text}
            ref={index === 0 ? element => void (first.current = element) : undefined}
            value={values[index]}
            onInput={event => setAt(index, (event.target as HTMLInputElement).value)}
          />
        ),
      )}
      <button class="btn pri" onClick={done}>
        Add
      </button>
      <button class="btn" onClick={close}>
        Cancel
      </button>
    </div>
  );
};

/* A section of a description: its title with its +, where something can be added, the row that adds, and its lines. */
const Section = ({
  title,
  fields,
  add,
  children,
}: {
  title: string;
  fields?: readonly Field[];
  add?: (values: readonly string[]) => void;
  children?: ComponentChildren;
}): VNode => {
  const [adding, setAdding] = useState(false);
  const empty = !children || (Array.isArray(children) && !children.flat().filter(Boolean).length);
  return (
    <section class="owl-section" data-section={title}>
      <h4>
        <span>{title}</span>
        {add && fields ? (
          <button class="ib" title={`Add to ${title}`} aria-label={`Add to ${title}`} onClick={() => setAdding(true)}>
            {ico('plus')}
          </button>
        ) : (
          ''
        )}
      </h4>
      {adding && add && fields ? <Adder fields={fields} add={add} close={() => setAdding(false)} /> : ''}
      {empty ? <p class="owl-empty">None</p> : <ul>{children}</ul>}
    </section>
  );
};

/* A line of a section: what it says, a named entity leading there, and its × where it can be taken away. */
const Line = ({
  children,
  go,
  remove,
}: {
  children: ComponentChildren;
  go?: () => void;
  remove?: () => void;
}): VNode => (
  <li>
    {go ? (
      <button class="owl-go" onClick={go}>
        {children}
      </button>
    ) : (
      <span class="owl-said">{children}</span>
    )}
    {remove ? (
      <button class="ib owl-x" title="Take it away" aria-label="Take it away" onClick={remove}>
        {ico('x')}
      </button>
    ) : (
      ''
    )}
  </li>
);

/* what the description of an entity is made with */
interface Describing {
  readonly ontology: Ontology;
  readonly value: string;
  readonly sort: EntitySort;
  /* changes the ontology as one command, or nothing where it cannot be changed */
  readonly edit?: (make: (editing: Editing) => void) => void;
  readonly go: (value: string) => void;
}

/* the element of a named term: the entity of the first sort it is of */
function elementOfTerm(ontology: Ontology, value: string): string | undefined {
  const sorts = ontology.entities.get(value)?.sorts;
  const sort = SORTS.find(one => sorts?.has(one));
  return sort ? elementOf(sort, value) : undefined;
}

/* the lines of the triples of a subject by a predicate: a name leads to it, an expression is said in Manchester syntax */
function linesOf(describing: Describing, subject: Term, predicate: string, keep?: (term: Term) => boolean): VNode[] {
  const { ontology, edit, go } = describing;
  return ownOf(ontology, subject)
    .filter(one => one.p === predicate && (!keep || keep(one.o)))
    .map(one => (
      <Line
        key={tripleKey(one)}
        go={one.o.t === 'iri' && ontology.entities.has(one.o.v) ? () => go((one.o as { v: string }).v) : undefined}
        remove={edit ? () => edit(editing => removeTriple(editing, tripleKey(one))) : undefined}
      >
        {said(ontology, one.o)}
      </Line>
    ));
}

/* the annotation properties offered: OWL's, RDFS's, SKOS's and Dublin Core's, and the ontology's own */
const annotationOptions = (ontology: Ontology): Option[] => [
  ...BUILT_IN_ANNOTATIONS.map((one): Option => [one, shortName(ontology, one)]),
  ...optionsOf(ontology, 'annotationProperty').filter(([value]) => !BUILT_IN_ANNOTATIONS.includes(value)),
];
const ANNOTATION_FIELDS = (ontology: Ontology): Field[] => [
  { options: annotationOptions(ontology), label: 'Annotation property' },
  { text: 'Value', label: 'Value' },
  { text: 'Language (en)', label: 'Language' },
];

/* the annotations of a subject, which every description starts with */
const Annotations = ({ describing, subject }: { describing: Describing; subject: Term }): VNode => {
  const { ontology, edit } = describing;
  const own = ownOf(ontology, subject).filter(one => !isStructural(ontology, one));
  return (
    <Section
      title="Annotations"
      fields={ANNOTATION_FIELDS(ontology)}
      add={
        edit &&
        (([property, value, language]) =>
          edit(editing => addAnnotation(editing, subject, property!, value ?? '', language)))
      }
    >
      {own.map(one => (
        <Line
          key={tripleKey(one)}
          remove={edit ? () => edit(editing => removeTriple(editing, tripleKey(one))) : undefined}
        >
          <span class="owl-key">{shortName(ontology, one.p)}</span> {said(ontology, one.o)}
        </Line>
      ))}
    </Section>
  );
};

/* whether a triple is of the structure of the ontology rather than an annotation of its subject */
function isStructural(ontology: Ontology, triple: Triple): boolean {
  const entity = ontology.entities.get(triple.s.t === 'iri' ? triple.s.v : '');
  const annotations = entity?.annotations ?? ontology.header.annotations;
  return !annotations.some(one => one.property === triple.p && termKey(one.value) === termKey(triple.o));
}

/* the restriction a class is given from the row that adds one: property, quantifier, what it is restricted to, count */
function restrictionFields(ontology: Ontology): Field[] {
  const isData = (value: string | undefined): boolean =>
    !!value && (ontology.entities.get(value)?.sorts.has('dataProperty') ?? false);
  return [
    { options: optionsOf(ontology, 'objectProperty', 'dataProperty'), label: 'Property' },
    { options: QUANTIFIERS.map((one): Option => [one, one]), label: 'Quantifier' },
    {
      options: ([property, quantifier]) =>
        quantifier === 'value'
          ? isData(property)
            ? []
            : optionsOf(ontology, 'individual')
          : isData(property)
            ? [
                ...(quantifier && ['min', 'max', 'exactly'].includes(quantifier)
                  ? [['', '(any value)'] as Option]
                  : []),
                ...BUILT_IN_DATATYPES.map((one): Option => [one, shortName(ontology, one)]),
                ...optionsOf(ontology, 'datatype'),
              ]
            : [
                ...(quantifier && ['min', 'max', 'exactly'].includes(quantifier)
                  ? [['', '(any individual)'] as Option]
                  : []),
                ...optionsOf(ontology, 'class'),
              ],
      label: 'Restricted to',
    },
    {
      text: 'Value or count',
      label: 'Value or count',
      when: ([property, quantifier]) =>
        ['min', 'max', 'exactly'].includes(quantifier ?? '') || (quantifier === 'value' && isData(property)),
    },
  ];
}
function addRestrictionOf(editing: Editing, value: string, values: readonly string[], equivalent: boolean): void {
  const [property, quantifier, filler, typed] = values;
  if (!property) throw new Error('A restriction names a property: declare an object or a data property first.');
  const ontology = editing.ontology;
  const data = ontology.entities.get(property)?.sorts.has('dataProperty') ?? false;
  const counted = ['min', 'max', 'exactly'].includes(quantifier ?? '');
  const count = counted ? Number((typed ?? '').trim()) : undefined;
  const term: Term | undefined =
    quantifier === 'value' && data ? valueFor(ontology, property, typed ?? '') : filler ? iri(filler) : undefined;
  addRestriction(editing, value, {
    property,
    quantifier: quantifier as Quantifier,
    ...(term ? { filler: term } : {}),
    ...(count !== undefined ? { count } : {}),
    equivalent,
  });
}

/* the description of a class */
const ClassDescription = ({ describing }: { describing: Describing }): VNode => {
  const { ontology, value, edit, go } = describing;
  const subject = iri(value);
  const classes = optionsOf(ontology, 'class').filter(([one]) => one !== value);
  const classOrRestriction: Field[] = [
    {
      options: [
        ['class', 'A class'],
        ['restriction', 'A restriction'],
      ],
      label: 'What',
    },
    ...restrictionFields(ontology).map((field, index): Field =>
      'options' in field
        ? {
            ...field,
            options: values =>
              values[0] === 'class'
                ? index === 0
                  ? classes
                  : []
                : typeof field.options === 'function'
                  ? field.options(values.slice(1))
                  : field.options,
          }
        : { ...field, when: values => values[0] === 'restriction' && (field.when?.(values.slice(1)) ?? true) },
    ),
  ];
  const adding =
    (predicate: string, equivalent: boolean) =>
    (values: readonly string[]): void =>
      edit?.(editing =>
        values[0] === 'class'
          ? setLinked(editing, value, predicate, values[1]!, true)
          : addRestrictionOf(editing, value, values.slice(1), equivalent),
      );
  return (
    <>
      <Annotations describing={describing} subject={subject} />
      <Section title="SubClass Of" fields={classOrRestriction} add={edit && adding(SUB_CLASS, false)}>
        {linesOf(describing, subject, SUB_CLASS)}
      </Section>
      <Section title="Equivalent To" fields={classOrRestriction} add={edit && adding(EQUIVALENT_CLASS, true)}>
        {linesOf(describing, subject, EQUIVALENT_CLASS)}
      </Section>
      <Section
        title="Disjoint With"
        fields={[{ options: classes, label: 'Class' }]}
        add={edit && (([other]) => other && edit(editing => setLinked(editing, value, DISJOINT_WITH, other, true)))}
      >
        {linesOf(describing, subject, DISJOINT_WITH)}
        {disjointGroupsOf(ontology, value).map(one => (
          <Line key={`all.${one}`} go={() => go(one)}>
            {shownName(ontology, one)}
          </Line>
        ))}
      </Section>
      <Section
        title="Instances"
        fields={[{ options: optionsOf(ontology, 'individual'), label: 'Individual' }]}
        add={edit && (([one]) => one && edit(editing => setLinked(editing, one, RDF_TYPE, value, true)))}
      >
        {instancesOf(ontology, value).map(one => (
          <Line
            key={one}
            go={() => go(one)}
            remove={edit ? () => edit(editing => setLinked(editing, one, RDF_TYPE, value, false)) : undefined}
          >
            {shownName(ontology, one)}
          </Line>
        ))}
      </Section>
    </>
  );
};

/* the description of an object, a data or an annotation property */
const PropertyDescription = ({ describing }: { describing: Describing }): VNode => {
  const { ontology, value, sort, edit } = describing;
  const subject = iri(value);
  const same = optionsOf(ontology, sort).filter(([one]) => one !== value);
  const classes = optionsOf(ontology, 'class');
  const ranges: Option[] =
    sort === 'dataProperty'
      ? [
          ...BUILT_IN_DATATYPES.map((one): Option => [one, shortName(ontology, one)]),
          ...optionsOf(ontology, 'datatype'),
        ]
      : classes;
  const linking = (predicate: string) => (values: readonly string[]) =>
    values[0] && edit?.(editing => setLinked(editing, value, predicate, values[0]!, true));
  const characteristics = CHARACTERISTICS.filter(([, , sorts]) => sorts.includes(sort));
  const has = new Set(characteristicsOf(ontology, value));
  return (
    <>
      <Annotations describing={describing} subject={subject} />
      {characteristics.length ? (
        <section class="owl-section" data-section="Characteristics">
          <h4>
            <span>Characteristics</span>
          </h4>
          <div class="owl-ticks">
            {characteristics.map(([name]) => (
              <label key={name}>
                <input
                  type="checkbox"
                  checked={has.has(name)}
                  disabled={!edit}
                  onChange={event =>
                    edit?.(editing =>
                      setCharacteristic(editing, value, name, (event.target as HTMLInputElement).checked),
                    )
                  }
                />
                {name}
              </label>
            ))}
          </div>
        </section>
      ) : (
        ''
      )}
      {sort !== 'annotationProperty' ? (
        <>
          <Section
            title="Domains (intersection)"
            fields={[{ options: classes, label: 'Class' }]}
            add={edit && linking(DOMAIN)}
          >
            {linesOf(describing, subject, DOMAIN)}
          </Section>
          <Section
            title="Ranges (intersection)"
            fields={[{ options: ranges, label: sort === 'dataProperty' ? 'Datatype' : 'Class' }]}
            add={edit && linking(RANGE)}
          >
            {linesOf(describing, subject, RANGE)}
          </Section>
        </>
      ) : (
        ''
      )}
      <Section
        title={sort === 'annotationProperty' ? 'SubProperty Of' : 'SubProperty Of'}
        fields={[{ options: same, label: 'Property' }]}
        add={edit && linking(PARENT_OF[sort]!)}
      >
        {linesOf(describing, subject, PARENT_OF[sort]!)}
      </Section>
      {sort !== 'annotationProperty' ? (
        <Section
          title="Equivalent To"
          fields={[{ options: same, label: 'Property' }]}
          add={edit && linking(EQUIVALENT_PROPERTY)}
        >
          {linesOf(describing, subject, EQUIVALENT_PROPERTY)}
        </Section>
      ) : (
        ''
      )}
      {sort === 'objectProperty' ? (
        <Section title="Inverse Of" fields={[{ options: same, label: 'Property' }]} add={edit && linking(INVERSE_OF)}>
          {linesOf(describing, subject, INVERSE_OF)}
        </Section>
      ) : (
        ''
      )}
      {sort !== 'annotationProperty' ? (
        <Section
          title="Disjoint With"
          fields={[{ options: same, label: 'Property' }]}
          add={edit && linking(`${OWL}propertyDisjointWith`)}
        >
          {linesOf(describing, subject, `${OWL}propertyDisjointWith`)}
        </Section>
      ) : (
        ''
      )}
    </>
  );
};

/* the description of an individual */
const IndividualDescription = ({ describing }: { describing: Describing }): VNode => {
  const { ontology, value, edit, go } = describing;
  const subject = iri(value);
  const others = optionsOf(ontology, 'individual').filter(([one]) => one !== value);
  const { object, data } = assertionsOf(ontology, value);
  const assertionLine = (one: Triple): VNode => (
    <Line key={tripleKey(one)} remove={edit ? () => edit(editing => removeTriple(editing, tripleKey(one))) : undefined}>
      <span class="owl-key">{shownName(ontology, one.p)}</span>{' '}
      {one.o.t === 'iri' && ontology.entities.has(one.o.v) ? (
        <button class="owl-go" onClick={() => go((one.o as { v: string }).v)}>
          {said(ontology, one.o)}
        </button>
      ) : (
        said(ontology, one.o)
      )}
    </Line>
  );
  return (
    <>
      <Annotations describing={describing} subject={subject} />
      <Section
        title="Types"
        fields={[{ options: optionsOf(ontology, 'class'), label: 'Class' }]}
        add={edit && (([one]) => one && edit(editing => setLinked(editing, value, RDF_TYPE, one, true)))}
      >
        {typesOf(ontology, value).map(one => (
          <Line
            key={one}
            go={() => go(one)}
            remove={edit ? () => edit(editing => setLinked(editing, value, RDF_TYPE, one, false)) : undefined}
          >
            {shownName(ontology, one)}
          </Line>
        ))}
      </Section>
      <Section
        title="Same Individual As"
        fields={[{ options: others, label: 'Individual' }]}
        add={edit && (([one]) => one && edit(editing => setLinked(editing, value, SAME_AS, one, true)))}
      >
        {linesOf(describing, subject, SAME_AS)}
      </Section>
      <Section
        title="Different Individuals"
        fields={[{ options: others, label: 'Individual' }]}
        add={edit && (([one]) => one && edit(editing => setLinked(editing, value, DIFFERENT_FROM, one, true)))}
      >
        {linesOf(describing, subject, DIFFERENT_FROM)}
      </Section>
      <Section
        title="Object Property Assertions"
        fields={[
          { options: optionsOf(ontology, 'objectProperty'), label: 'Property' },
          { options: optionsOf(ontology, 'individual'), label: 'Individual' },
        ]}
        add={
          edit &&
          (([property, other]) => property && other && edit(editing => addAssertion(editing, value, property, other)))
        }
      >
        {object.map(assertionLine)}
      </Section>
      <Section
        title="Data Property Assertions"
        fields={[
          { options: optionsOf(ontology, 'dataProperty'), label: 'Property' },
          { text: 'Value', label: 'Value' },
        ]}
        add={
          edit &&
          (([property, typed]) => property && edit(editing => addAssertion(editing, value, property, typed ?? '')))
        }
      >
        {data.map(assertionLine)}
      </Section>
    </>
  );
};

/* the ontology itself: its IRI, its version IRI, its imports, its annotations, its prefixes and its metrics */
const OntologyDescription = ({
  ontology,
  edit,
}: {
  ontology: Ontology;
  edit?: (make: (editing: Editing) => void) => void;
}): VNode => {
  const { header } = ontology;
  const describing: Describing = {
    ontology,
    value: header.iri ?? '',
    sort: 'class',
    ...(edit ? { edit } : {}),
    go: () => undefined,
  };
  const subject = header.subject ?? iri('');
  return (
    <div class="owl-describe owl-header scroll">
      <h3>{header.iri ?? 'This ontology has no IRI'}</h3>
      <dl class="owl-facts">
        <dt>Ontology IRI</dt>
        <dd>{header.iri ?? 'None'}</dd>
        <dt>Version IRI</dt>
        <dd>{header.versionIri ?? 'None'}</dd>
      </dl>
      <Section
        title="Imports"
        fields={[{ text: 'https://example.org/other-ontology', label: 'IRI of the ontology it imports' }]}
        add={
          edit &&
          (([one]) => one?.trim() && edit(editing => setHeader(editing, { imports: [...header.imports, one.trim()] })))
        }
      >
        {header.imports.map(one => (
          <Line
            key={one}
            remove={
              edit
                ? () => edit(editing => setHeader(editing, { imports: header.imports.filter(other => other !== one) }))
                : undefined
            }
          >
            {one}
          </Line>
        ))}
      </Section>
      {header.subject ? (
        <Annotations describing={describing} subject={subject} />
      ) : (
        <Section
          title="Annotations"
          fields={ANNOTATION_FIELDS(ontology)}
          add={
            edit &&
            (([property, value, language]) =>
              edit(editing => addAnnotation(editing, headerSubject(editing), property!, value ?? '', language)))
          }
        />
      )}
      <section class="owl-section" data-section="Prefixes">
        <h4>
          <span>Prefixes</span>
        </h4>
        <table class="grid owl-prefixes">
          <tbody>
            {Object.entries(ontology.turtle.prefixes).map(([name, space]) => (
              <tr key={name}>
                <td>{name}:</td>
                <td>{space}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section class="owl-section" data-section="Metrics">
        <h4>
          <span>Metrics</span>
        </h4>
        <table class="grid owl-metrics">
          <tbody>
            <tr>
              <td>Axioms (triples)</td>
              <td class="num">{ontology.triples.length}</td>
            </tr>
            {SORTS.map(sort => (
              <tr key={sort}>
                <td>{SORT_NAMES[sort][1]}</td>
                <td class="num">{entitiesOf(ontology, sort).length}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
};

/* the description of the entity marked, or what to do where none is */
const Description = ({ describing, item }: { describing: Describing | undefined; item: Item }): VNode => {
  if (!describing)
    return (
      <div class="owl-describe owl-nothing">
        <p>Pick an entity to see what the ontology says of it, or add one from the Toolbox.</p>
      </div>
    );
  const { ontology, value, sort } = describing;
  return (
    <div class="owl-describe scroll" data-of={item.id}>
      <h3>
        <span class={'sq c-' + COLOUR_OF[sort]}></span>
        {shownName(ontology, value)}
        <span class="owl-iri">{value}</span>
      </h3>
      {sort === 'class' ? (
        <ClassDescription describing={describing} />
      ) : sort === 'individual' ? (
        <IndividualDescription describing={describing} />
      ) : sort === 'datatype' ? (
        <Annotations describing={describing} subject={iri(value)} />
      ) : (
        <PropertyDescription describing={describing} />
      )}
    </div>
  );
};

/* how wide the list of entities is, as its sash was last dragged to in this browser, for every ontology */
const TREE_WIDTH = 'owl-tree-width';
const treeWidth = (host: ToolHost): number => {
  const kept = host.shell.looked(TREE_WIDTH);
  return typeof kept === 'number' ? kept : 320;
};
/* the sash between the list and the description is followed until it is let go, and the width it leaves is kept */
function resized(event: PointerEvent, host: ToolHost): void {
  const bar = event.currentTarget as HTMLElement;
  const box = bar.parentElement!;
  const from = (bar.previousElementSibling as HTMLElement).offsetWidth;
  let width = from;
  follow(event, bar, {
    move: dx => {
      width = clamp(from + dx, 180, Math.max(180, box.offsetWidth - 240));
      box.style.setProperty('--owl-tree', `${width}px`);
    },
    up: () => host.shell.look(TREE_WIDTH, width),
  });
}

/* the tab an element is on */
const tabOf = (element: string): OwlTab | undefined => (element === HEADER ? HEADER : entityOf(element)?.sort);

export const OwlDesigner = (
  shown: Shown<OwlBox> & {
    /* opens the context menu of an element at a point of the page; false where it has nothing to offer */
    menu: (element: string, x: number, y: number) => boolean;
  },
): VNode => {
  const { host, item, doc, picked, pick, locked, change, menu } = shown;
  const [tab, show] = useState<OwlTab>(() => tabOf(picked) ?? 'class');
  const [search, find] = useState('');
  const [shut, setShut] = useState<ReadonlySet<string>>(new Set());
  const root = useRef<HTMLDivElement>(null);
  const picking = useRef(pick);
  picking.current = pick;
  /* an entity that Link brings into view (REVEAL) is marked, on whichever tab it is: one on another tab is found by its
     hidden mark, and shows once its tab does */
  useEffect(() => {
    const at = root.current;
    if (!at) return;
    const reveal = (event: Event): void => {
      const marked = (event.target as HTMLElement).closest<HTMLElement>('[data-el]');
      const element = marked?.dataset.el;
      if (!element) return;
      if (marked.closest('.owl-linked')) event.preventDefault();
      picking.current(element);
    };
    at.addEventListener(REVEAL, reveal);
    return () => at.removeEventListener(REVEAL, reveal);
  }, []);
  /* what was marked from elsewhere, as by the Toolbox or Link, shows on the tab it is on */
  useEffect(() => {
    const on = tabOf(picked);
    if (on && on !== tab) show(on);
  }, [picked]);
  useEffect(() => {
    if (!picked) return;
    root.current
      ?.querySelector<HTMLElement>(`.owl-list [data-el="${CSS.escape(picked)}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [picked, tab]);
  if (!doc) return <div class="tool owl" ref={root}></div>;
  /* the Diagram: the classes and individuals as a graph, changed on it as well (graph.tsx) */
  if (shown.shows === 'diagram')
    return (
      <div class="tool owl" ref={root}>
        <OwlGraph {...shown} />
      </div>
    );
  const { ontology, stale } = ontologyOfItem(item, doc.text);
  const edit =
    locked || stale ? undefined : (make: (editing: Editing) => void): void => void changed(host, item, change, make);
  const entity = entityOf(picked);
  const describing: Describing | undefined =
    entity && tab !== HEADER && entity.sort === tab && ontology.entities.get(entity.value)?.sorts.has(entity.sort)
      ? {
          ontology,
          value: entity.value,
          sort: entity.sort,
          ...(edit ? { edit } : {}),
          go: value => {
            const element = elementOfTerm(ontology, value);
            if (element) pick(element);
          },
        }
      : undefined;
  return (
    <div class="tool owl" ref={root}>
      <Side>
        <TabStrip label="What the ontology shows" id="owl-tabs" inline>
          {TABS.map(([name, label]) => (
            <Tab
              key={name}
              on={tab === name}
              data-tab={name}
              choose={() => {
                show(name);
                if (name === HEADER) pick(HEADER);
              }}
            >
              {label}
            </Tab>
          ))}
        </TabStrip>
      </Side>
      {stale ? (
        <p class="owl-stale" role="status">
          The text is not Turtle at line {stale.line}, column {stale.column}: {stale.message}. This shows the ontology
          as it was last read.
        </p>
      ) : (
        ''
      )}
      {/* every entity that is linked is there to be found by Link, on whichever tab it is (REVEAL) */}
      <div class="owl-linked" hidden>
        {[...ontology.entities.values()]
          .filter(one => one.id && !(tab !== HEADER && one.sorts.has(tab)))
          .map(one => (
            <span key={one.iri} data-item={one.id} data-el={elementOfTerm(ontology, one.iri)}></span>
          ))}
      </div>
      {tab === HEADER ? (
        <OntologyDescription ontology={ontology} {...(edit ? { edit } : {})} />
      ) : (
        <div class={'owl-split' + (stale ? ' stale' : '')} style={{ '--owl-tree': `${treeWidth(host)}px` }}>
          <div class="owl-left">
            <div class="owl-find">
              <Search value={search} find={find} label="Search these entities" />
            </div>
            <EntityList
              host={host}
              item={item}
              ontology={ontology}
              sort={tab}
              search={search}
              shut={shut}
              fold={key => {
                const next = new Set(shut);
                if (next.has(key)) next.delete(key);
                else next.add(key);
                setShut(next);
              }}
              picked={picked}
              pick={pick}
              menu={menu}
            />
          </div>
          <Sash id="owl-sash" grab={event => resized(event, host)} />
          <Description describing={describing} item={item} />
        </div>
      )}
    </div>
  );
};
