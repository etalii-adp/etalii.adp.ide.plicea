id: babgbl5qyi2hd4jz0y53nc0ln
name: "Team"
kind: adp/knowledge-designer@0.0.1
properties:
  - { id: name, name: "Name", type: text, title: true }
  - { id: role, name: "Role", type: selection, options: [{ id: lead, name: "Product lead", colour: red }, { id: data, name: "Data engineer", colour: blue }, { id: ontology, name: "Ontologist", colour: purple }, { id: front, name: "Front-end developer", colour: green }] }
  - { id: areas, name: "Works on", type: multipleSelection, options: [{ id: ingestion, name: "Ingestion", colour: blue }, { id: ontology, name: "Ontology", colour: purple }, { id: ai, name: "AI", colour: orange }, { id: analysis, name: "Data analysis", colour: teal }, { id: portal, name: "Portal", colour: green }, { id: delivery, name: "Delivery" }, { id: quality, name: "Quality", colour: red }] }
  - { id: since, name: "With the team since", type: date }
  - { id: knows, name: "Knows best", type: link }
views:
  - { id: everyone, name: "Everyone", columns: [{ property: name, calculate: count-all }, { property: role, calculate: count-unique }, { property: areas, calculate: count-unique }, { property: since, calculate: earliest }], sorts: [{ property: since }] }
  - { id: by-role, name: "By role", columns: [{ property: name, calculate: count-all }, { property: role, calculate: count-unique }, { property: areas, calculate: count-unique }, { property: since, calculate: earliest }], groupBy: role }
rows:
  - { id: priya, cells: [{ property: name, text: "Priya Nair" }, { property: role, option: lead }, { property: areas, options: [{ option: ai }, { option: analysis }, { option: quality }] }, { property: since, date: "2025-03-01" }, { property: knows, item: 8knao1ntkrsyy347xixek3eui }] }
  - { id: jonas, cells: [{ property: name, text: "Jonas Weber" }, { property: role, option: data }, { property: areas, options: [{ option: ingestion }, { option: delivery }] }, { property: since, date: "2025-03-01" }, { property: knows, item: 66wvfehlkou3negd9mpbx3obm }] }
  - { id: mei, cells: [{ property: name, text: "Mei Tanaka" }, { property: role, option: ontology }, { property: areas, options: [{ option: ontology }] }, { property: since, date: "2025-09-15" }, { property: knows, item: 4ongp8tuxohjxdo625kxwxxzc }] }
  - { id: sam, cells: [{ property: name, text: "Sam Rivera" }, { property: role, option: front }, { property: areas, options: [{ option: portal }] }, { property: since, date: "2026-02-01" }, { property: knows, item: ewqw6tekuj0q0bd45boi3yhz4 }] }
