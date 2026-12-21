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
import { Sash, Search, Side, Tab, TabStrip, type Item, type Shown } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { iri, RDF_TYPE, type Term, type Triple, tripleKey } from '../format/turtle';
import {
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
  entitiesOf,
  instancesOf,
  ownOf,
  shortName,
  shownName,
  typesOf,
  type Ontology,
} from '../model/owl';
import { said } from '../model/manchester';
import {
  addAnnotation,
  addAssertion,
  removeTriple,
  setCharacteristic,
  setHeader,
  setLinked,
  headerSubject,
  type Editing,
} from '../model/edit';
import { EntityList } from './rows.tsx';
import { OwlGraph } from './graph.tsx';
import { COLOUR_OF, HEADER, type OwlBox } from './shared';
import {
  viewWith,
  disjointGroupsOf,
  TABS,
  type Field,
  optionsOf,
  type Describing,
  elementOfTerm,
  ANNOTATION_FIELDS,
  treeWidth,
  resized,
  useAdder,
  useSection,
  useAnnotations,
  useClassDescription,
  usePropertyDescription,
  useOntologyDescription,
  useIndividualDescription,
  useDescription,
  useOwlDesigner,
} from './opened';
import { present } from '../../../../../core/platform/present';

/* The row that adds to a section, under its title once its + is pressed: its fields, and Add, which hands their values
   over and closes it; Escape closes it too. */
const Adder = (props: {
  fields: readonly Field[];
  add: (values: readonly string[]) => void;
  close: () => void;
}): VNode => {
  const { values, first, listed, shown, setAt, done, fields, close } = useAdder(props);

  return (
    <div
      class="owl-adder"
      onKeyDown={event => {
        if (event.key === 'Escape') {
          close();
        }
        if (event.key === 'Enter' && (event.target as HTMLElement).tagName === 'INPUT') {
          done();
        }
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
            onChange={event => {
              setAt(index, (event.target as HTMLSelectElement).value);
            }}
          >
            {present(listed[index], 'listed[index]').map(([value, label]) => (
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
            onInput={event => {
              setAt(index, (event.target as HTMLInputElement).value);
            }}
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
const Section = (props: {
  title: string;
  fields?: readonly Field[];
  add?: (values: readonly string[]) => void;
  children?: ComponentChildren;
}): VNode => {
  const { adding, setAdding, empty, title, fields, add, children } = useSection(props);

  return (
    <section class="owl-section" data-section={title}>
      <h4>
        <span>{title}</span>
        {add && fields ? (
          <button
            class="ib"
            title={`Add to ${title}`}
            aria-label={`Add to ${title}`}
            onClick={() => {
              setAdding(true);
            }}
          >
            {ico('plus')}
          </button>
        ) : (
          ''
        )}
      </h4>
      {adding && add && fields ? (
        <Adder
          fields={fields}
          add={add}
          close={() => {
            setAdding(false);
          }}
        />
      ) : (
        ''
      )}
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

/* the lines of the triples of a subject by a predicate: a name leads to it, an expression is said in Manchester syntax */
function linesOf(describing: Describing, subject: Term, predicate: string, keep?: (term: Term) => boolean): VNode[] {
  const { ontology, edit, go } = describing;
  return ownOf(ontology, subject)
    .filter(one => one.p === predicate && (!keep || keep(one.o)))
    .map(one => (
      <Line
        key={tripleKey(one)}
        go={
          one.o.t === 'iri' && ontology.entities.has(one.o.v)
            ? () => {
                go((one.o as { v: string }).v);
              }
            : undefined
        }
        remove={
          edit
            ? () => {
                edit(editing => {
                  removeTriple(editing, tripleKey(one));
                });
              }
            : undefined
        }
      >
        {said(ontology, one.o)}
      </Line>
    ));
}

/* the annotations of a subject, which every description starts with */
const Annotations = (props: { describing: Describing; subject: Term }): VNode => {
  const { ontology, edit, own, subject } = useAnnotations(props);

  return (
    <Section
      title="Annotations"
      fields={ANNOTATION_FIELDS(ontology)}
      add={
        edit &&
        (([property, value, language]) => {
          edit(editing => {
            addAnnotation(editing, subject, present(property, 'property'), value ?? '', language);
          });
        })
      }
    >
      {own.map(one => (
        <Line
          key={tripleKey(one)}
          remove={
            edit
              ? () => {
                  edit(editing => {
                    removeTriple(editing, tripleKey(one));
                  });
                }
              : undefined
          }
        >
          <span class="owl-key">{shortName(ontology, one.p)}</span> {said(ontology, one.o)}
        </Line>
      ))}
    </Section>
  );
};

/* the description of a class */
const ClassDescription = (props: { describing: Describing }): VNode => {
  const { ontology, value, edit, go, subject, classes, classOrRestriction, adding, describing } =
    useClassDescription(props);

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
        add={
          edit &&
          (([other]) =>
            other &&
            edit(editing => {
              setLinked(editing, value, DISJOINT_WITH, other, true);
            }))
        }
      >
        {linesOf(describing, subject, DISJOINT_WITH)}
        {disjointGroupsOf(ontology, value).map(one => (
          <Line
            key={`all.${one}`}
            go={() => {
              go(one);
            }}
          >
            {shownName(ontology, one)}
          </Line>
        ))}
      </Section>
      <Section
        title="Instances"
        fields={[{ options: optionsOf(ontology, 'individual'), label: 'Individual' }]}
        add={
          edit &&
          (([one]) =>
            one &&
            edit(editing => {
              setLinked(editing, one, RDF_TYPE, value, true);
            }))
        }
      >
        {instancesOf(ontology, value).map(one => (
          <Line
            key={one}
            go={() => {
              go(one);
            }}
            remove={
              edit
                ? () => {
                    edit(editing => {
                      setLinked(editing, one, RDF_TYPE, value, false);
                    });
                  }
                : undefined
            }
          >
            {shownName(ontology, one)}
          </Line>
        ))}
      </Section>
    </>
  );
};

/* the description of an object, a data or an annotation property */
const PropertyDescription = (props: { describing: Describing }): VNode => {
  const { value, sort, edit, subject, same, classes, ranges, linking, characteristics, has, describing } =
    usePropertyDescription(props);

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
                    edit?.(editing => {
                      setCharacteristic(editing, value, name, (event.target as HTMLInputElement).checked);
                    })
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
        add={edit && linking(present(PARENT_OF[sort], 'PARENT_OF[sort]'))}
      >
        {linesOf(describing, subject, present(PARENT_OF[sort], 'PARENT_OF[sort]'))}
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
const IndividualDescription = (props: { describing: Describing }): VNode => {
  const { describing, ontology, value, edit, go, subject, others, object, data } = useIndividualDescription(props);

  const assertionLine = (one: Triple): VNode => (
    <Line
      key={tripleKey(one)}
      remove={
        edit
          ? () => {
              edit(editing => {
                removeTriple(editing, tripleKey(one));
              });
            }
          : undefined
      }
    >
      <span class="owl-key">{shownName(ontology, one.p)}</span>{' '}
      {one.o.t === 'iri' && ontology.entities.has(one.o.v) ? (
        <button
          class="owl-go"
          onClick={() => {
            go((one.o as { v: string }).v);
          }}
        >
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
        add={
          edit &&
          (([one]) =>
            one &&
            edit(editing => {
              setLinked(editing, value, RDF_TYPE, one, true);
            }))
        }
      >
        {typesOf(ontology, value).map(one => (
          <Line
            key={one}
            go={() => {
              go(one);
            }}
            remove={
              edit
                ? () => {
                    edit(editing => {
                      setLinked(editing, value, RDF_TYPE, one, false);
                    });
                  }
                : undefined
            }
          >
            {shownName(ontology, one)}
          </Line>
        ))}
      </Section>
      <Section
        title="Same Individual As"
        fields={[{ options: others, label: 'Individual' }]}
        add={
          edit &&
          (([one]) =>
            one &&
            edit(editing => {
              setLinked(editing, value, SAME_AS, one, true);
            }))
        }
      >
        {linesOf(describing, subject, SAME_AS)}
      </Section>
      <Section
        title="Different Individuals"
        fields={[{ options: others, label: 'Individual' }]}
        add={
          edit &&
          (([one]) =>
            one &&
            edit(editing => {
              setLinked(editing, value, DIFFERENT_FROM, one, true);
            }))
        }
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
          (([property, other]) =>
            property &&
            other &&
            edit(editing => {
              addAssertion(editing, value, property, other);
            }))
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
          (([property, typed]) =>
            property &&
            edit(editing => {
              addAssertion(editing, value, property, typed ?? '');
            }))
        }
      >
        {data.map(assertionLine)}
      </Section>
    </>
  );
};

/* the ontology itself: its IRI, its version IRI, its imports, its annotations, its prefixes and its metrics */
const OntologyDescription = (props: {
  ontology: Ontology;
  edit?: (make: (editing: Editing) => void) => void;
}): VNode => {
  const { header, describing, subject, ontology, edit } = useOntologyDescription(props);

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
          (([one]) =>
            one?.trim() &&
            edit(editing => {
              setHeader(editing, { imports: [...header.imports, one.trim()] });
            }))
        }
      >
        {header.imports.map(one => (
          <Line
            key={one}
            remove={
              edit
                ? () => {
                    edit(editing => {
                      setHeader(editing, { imports: header.imports.filter(other => other !== one) });
                    });
                  }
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
            (([property, value, language]) => {
              edit(editing => {
                addAnnotation(editing, headerSubject(editing), present(property, 'property'), value ?? '', language);
              });
            })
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
const Description = (props: { describing: Describing | undefined; item: Item }): VNode => {
  const shown = useDescription(props);
  if (shown.stop === 0) {
    return (
      <div class="owl-describe owl-nothing">
        <p>Pick an entity to see what the ontology says of it, or add one from the Toolbox.</p>
      </div>
    );
  }
  const { describing, item, ontology, value, sort } = shown;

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

export const OwlDesigner = (
  shown: Shown<OwlBox> & {
    /* opens the context menu of an element at a point of the page; false where it has nothing to offer */
    menu: (element: string, x: number, y: number) => boolean;
  },
): VNode => {
  const presented = useOwlDesigner(shown);
  if (presented.stop === 0) {
    const { root } = presented;
    return <div class="tool owl" ref={root}></div>;
  }
  if (presented.stop === 1) {
    const { shown, root } = presented;
    return (
      <div class="tool owl" ref={root}>
        <OwlGraph {...shown} />
      </div>
    );
  }
  const {
    host,
    item,
    picked,
    pick,
    menu,
    tab,
    show,
    search,
    find,
    shut,
    setShut,
    root,
    ontology,
    stale,
    edit,
    describing,
  } = presented;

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
                if (name === HEADER) {
                  pick(HEADER);
                }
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
                if (next.has(key)) {
                  next.delete(key);
                } else {
                  next.add(key);
                }
                setShut(next);
              }}
              picked={picked}
              pick={pick}
              menu={menu}
            />
          </div>
          <Sash
            id="owl-sash"
            grab={event => {
              resized(event, host);
            }}
          />
          <Description describing={describing} item={item} />
        </div>
      )}
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ OwlDesigner });
