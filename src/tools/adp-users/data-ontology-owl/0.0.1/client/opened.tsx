/* What the designer of an OWL ontology looks like, after Protégé: a row of tabs beside the breadcrumbs, one for the
   ontology itself and one for each sort of entity (classes, object properties, data properties, annotation
   properties, individuals, datatypes); on each tab the entities of its sort as a hierarchy or a list (rows.tsx), and
   beside it the description of the one marked, as Protégé's description view has it: its annotations, its
   superclasses and class expressions, equivalent and disjoint classes, the domains, ranges, characteristics and
   inverses of a property, and the types and property assertions of an individual. Each section adds what it holds with
   its + and takes a part away with its ×; a name in it leads to that entity. The ontology tab shows its IRI, version
   IRI, imports, annotations, prefixes and how many entities of each sort it has. While the text is no Turtle, what
   was read last stays shown, marked as out of date, with where the text breaks. */
import { type Describing, elementOfTerm, resized, treeWidth } from './opened';
import { type Item, Sash, Search, type Shown, Side, Tab, TabStrip } from '../../../../../core/client/portal/tool/kit';
import type { VNode } from 'preact';
import { useDescription, useOwlDesigner } from './opened/use-owl-designer';
import { COLOUR_OF, HEADER, type OwlBox } from './shared';
import { shownName } from '../format/ontology-parts';
import { Annotations, ClassDescription } from './opened/class-description.tsx';
import { IndividualDescription, OntologyDescription, PropertyDescription } from './opened/property-and-individual.tsx';
import { iri } from '../format/turtle';
import { OwlGraph } from './graph.tsx';
import { TABS, viewWith } from './opened/view-with';
import { EntityList } from './rows.tsx';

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
