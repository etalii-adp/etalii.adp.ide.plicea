/* What other tools may use of XSD, on either side (etalii.adp spec 117, contracts/library-xsd.md): a text checked
   against a set of schema files, or for being well-formed alone, each finding with its line and column. */
export { checkXml, wellFormed, type SchemaSet, type XmlFinding } from './validate';
