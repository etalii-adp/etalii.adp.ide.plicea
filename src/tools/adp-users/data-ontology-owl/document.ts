/* An OWL ontology, as its tool reads it: the text of its .ttl file, as it is. It is Turtle (format/turtle.ts), read
   into an ontology of OWL 2 (model/owl.ts) whenever it is shown, checked or changed, and changed as that text, in which
   only the statements a change touched are written again (format/write.ts). */
export type OwlText = string;
