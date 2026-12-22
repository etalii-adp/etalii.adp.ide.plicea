/* What a new OWL ontology starts with: the ontology itself, named in a namespace made of its name, and a few entities
   of each sort, so that each tab of the designer shows what it is for; a person renames or removes them. */
const slugOf = (name: string): string =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|(?<!-)-+$/g, '') || 'ontology';

export const newExampleFile = (name = 'Ontology'): string => {
  const base = `http://example.org/${slugOf(name)}`;
  const title = name.trim() || 'Ontology';
  return `@prefix : <${base}#> .
@prefix owl: <http://www.w3.org/2002/07/owl#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

<${base}> a owl:Ontology ;
    rdfs:label ${JSON.stringify(title)}@en ;
    rdfs:comment "Its classes, properties and individuals. Add more from the Toolbox."@en .

:Agent a owl:Class ;
    rdfs:label "Agent"@en .

:Person a owl:Class ;
    rdfs:subClassOf :Agent ;
    rdfs:label "Person"@en .

:Organisation a owl:Class ;
    rdfs:subClassOf :Agent ;
    owl:disjointWith :Person ;
    rdfs:label "Organisation"@en .

:worksFor a owl:ObjectProperty ;
    rdfs:domain :Person ;
    rdfs:range :Organisation ;
    rdfs:label "works for"@en .

:name a owl:DatatypeProperty , owl:FunctionalProperty ;
    rdfs:domain :Agent ;
    rdfs:range xsd:string ;
    rdfs:label "name"@en .
`;
};

/* What a new one starts with where the agent adds it, to fill it itself: the ontology itself, and no entity. */
export const newEmptyFile = (name = 'Ontology'): string => {
  const base = `http://example.org/${slugOf(name)}`;
  const title = name.trim() || 'Ontology';
  return `@prefix : <${base}#> .
@prefix owl: <http://www.w3.org/2002/07/owl#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

<${base}> a owl:Ontology ;
    rdfs:label ${JSON.stringify(title)}@en .
`;
};
