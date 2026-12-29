# What the BIM model is made of

`schema-names.ts` and the `names-*.ts` beside it hold the names of the entities, attributes and value types of IFC2x3, IFC4 and IFC4x3, as buildingSMART International publishes them (ISO 16739-1). They were listed once with the Python package [ifcopenshell](https://pypi.org/project/ifcopenshell/) 0.9.0, which reads the published schemas; no code of it is used or shipped, and neither are the texts of the schemas.

Reading and writing STEP files and ifcXML, the shapes of the elements, the openings cut out of walls, the formulas and the checks are Plicea's own. The 3D view is three.js, through the scene library (`src/tools/libraries/library-scene`), and the XML is read by the XML library (`src/tools/libraries/library-xml`).

While it was made, the volumes of its shapes were compared with those ifcopenshell works out, and the `.ifc` files it writes were checked against the rules of the schema with the same package. What it writes as ifcXML was read back and compared with the model it came from, and was not checked against buildingSMART's XML Schema.
