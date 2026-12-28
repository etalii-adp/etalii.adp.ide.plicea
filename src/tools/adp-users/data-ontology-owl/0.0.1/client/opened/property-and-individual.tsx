/* What the descriptions of a property, of an individual and of the ontology look like. */
import { ANNOTATION_FIELDS, type Describing, optionsOf } from '../opened';
import type { VNode } from 'preact';
import { useIndividualDescription, useOntologyDescription, usePropertyDescription } from './use-owl-designer';
import { Annotations, Line, Section, linesOf } from './class-description.tsx';
import {
  addAnnotation,
  addAssertion,
  headerSubject,
  removeTriple,
  setCharacteristic,
  setHeader,
  setLinked,
} from '../../format/edit';
import {
  DIFFERENT_FROM,
  DOMAIN,
  EQUIVALENT_PROPERTY,
  INVERSE_OF,
  OWL,
  type Ontology,
  RANGE,
  SAME_AS,
  SORTS,
  SORT_NAMES,
} from '../../format/owl';
import { present } from '../../../../../../core/platform/present';
import { PARENT_OF, entitiesOf, shownName, typesOf } from '../../format/ontology-parts';
import { RDF_TYPE, type Triple, tripleKey } from '../../format/turtle';
import { said } from '../../format/manchester';
import type { Editing } from '../../format/entities';

/* the description of an object, a data or an annotation property */
export const PropertyDescription = (props: { describing: Describing }): VNode => {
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
        title="SubProperty Of"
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
export const IndividualDescription = (props: { describing: Describing }): VNode => {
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
          (([one]) => {
            if (one) {
              edit(editing => {
                setLinked(editing, value, RDF_TYPE, one, true);
              });
            }
          })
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
          (([one]) => {
            if (one) {
              edit(editing => {
                setLinked(editing, value, SAME_AS, one, true);
              });
            }
          })
        }
      >
        {linesOf(describing, subject, SAME_AS)}
      </Section>
      <Section
        title="Different Individuals"
        fields={[{ options: others, label: 'Individual' }]}
        add={
          edit &&
          (([one]) => {
            if (one) {
              edit(editing => {
                setLinked(editing, value, DIFFERENT_FROM, one, true);
              });
            }
          })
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
          (([property, other]) => {
            if (property && other) {
              edit(editing => {
                addAssertion(editing, value, property, other);
              });
            }
          })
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
          (([property, typed]) => {
            if (property) {
              edit(editing => {
                addAssertion(editing, value, property, typed ?? '');
              });
            }
          })
        }
      >
        {data.map(assertionLine)}
      </Section>
    </>
  );
};

/* the ontology itself: its IRI, its version IRI, its imports, its annotations, its prefixes and its metrics */
export const OntologyDescription = (props: {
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
          (([one]) => {
            if (one?.trim()) {
              edit(editing => {
                setHeader(editing, { imports: [...header.imports, one.trim()] });
              });
            }
          })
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
