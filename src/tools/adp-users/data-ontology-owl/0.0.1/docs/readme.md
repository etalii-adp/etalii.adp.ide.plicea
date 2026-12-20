# OWL Ontology

A designer of OWL 2 ontologies kept as Turtle: classes, properties, individuals and annotations on tabs as Protégé shows them, each linkable with the items of a solution.

![The grid ontology of the Atlas platform, its classes as a hierarchy beside the description of a substation](owl-ontology.png)

## What you can do

- Browse the ontology on its tabs: the ontology itself, classes, object properties, data properties, annotation properties, individuals and datatypes, each as a hierarchy or a list you can search.
- Read and change what the ontology says of an entity beside it: its annotations, superclasses and restrictions (`hasPart some Breaker`), equivalent and disjoint classes, the domains, ranges, characteristics and inverses of a property, and the types and property assertions of an individual.
- See the ontology as a Diagram, as Protégé's OntoGraf draws one: the classes as a tree with their individuals beside them, and arrows for subclasses, types, object properties and what an individual has. Draw an arrow from one node to another to make a subclass, give an individual its class or say what it has, rename a node in place, and delete a node or an arrow.
- Add entities from the Toolbox, under the one that is marked, or from an entity's context menu.
- Rename an entity, set its label and comment, and change what it is under in the Properties.
- Link any class, property or individual with an item of another document of the solution, and go from one to the other.
- See what does not hold in the Problems: Turtle that cannot be read, entities used but not declared, a value that does not fit the range of its property.
- Work on it together with others, and let the agent add, rename and relate entities, add restrictions and assertions, and describe the ontology.

## How it is kept

One `.ttl` file in Turtle, the RDF form of OWL 2. Only the statements a change touches are rewritten, so the rest of the file, its comments and its layout stay as they were. A link with another item is kept as a `plicea:item` annotation of the entity.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
