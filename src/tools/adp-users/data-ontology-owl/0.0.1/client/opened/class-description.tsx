/* What the description of a class of an ontology looks like. */
import { Dropdown } from '../../../../../../core/client/portal/tool/kit';
import {
  ANNOTATION_FIELDS,
  type Describing,
  type Field,
  optionsOf,
  useAdder,
  useAnnotations,
  useClassDescription,
  useSection,
} from '../opened';
import type { ComponentChildren, VNode } from 'preact';
import { present } from '../../../../../../core/platform/present';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import { RDF_TYPE, type Term, tripleKey } from '../../format/turtle';
import { instancesOf, ownOf, shortName, shownName } from '../../format/ontology-parts';
import { addAnnotation, removeTriple, setLinked } from '../../format/edit';
import { said } from '../../format/manchester';
import { DISJOINT_WITH, EQUIVALENT_CLASS, SUB_CLASS } from '../../format/owl';
import { disjointGroupsOf } from './view-with';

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
      role="presentation"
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
          <Dropdown
            key={index}
            aria-label={field.label}
            at={index === 0 ? element => void (first.current = element) : null}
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
          </Dropdown>
        ) : field.when && !field.when(shown) ? (
          ''
        ) : (
          <input
            key={index}
            class="in"
            aria-label={field.label}
            placeholder={field.text}
            ref={index === 0 ? element => void (first.current = element) : null}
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
export const Section = (props: {
  title: string;
  fields?: readonly Field[];
  add?: ((values: readonly string[]) => void) | undefined;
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
export const Line = ({
  children,
  go,
  remove,
}: {
  children: ComponentChildren;
  go?: (() => void) | undefined;
  remove?: (() => void) | undefined;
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
export function linesOf(
  describing: Describing,
  subject: Term,
  predicate: string,
  keep?: (term: Term) => boolean,
): VNode[] {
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
export const Annotations = (props: { describing: Describing; subject: Term }): VNode => {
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
export const ClassDescription = (props: { describing: Describing }): VNode => {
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
          (([other]) => {
            if (other) {
              edit(editing => {
                setLinked(editing, value, DISJOINT_WITH, other, true);
              });
            }
          })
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
          (([one]) => {
            if (one) {
              edit(editing => {
                setLinked(editing, one, RDF_TYPE, value, true);
              });
            }
          })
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
