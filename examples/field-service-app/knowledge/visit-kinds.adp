id: y1k38w6ql22x1et8to2hahpmf
name: "Kinds of visit"
kind: adp/knowledge-designer@0.0.1
properties:
  - { id: name, name: "Name", type: text, title: true }
  - { id: steps, name: "Steps", type: number }
  - { id: minutes, name: "Minutes planned", type: number }
  - { id: photos, name: "Photos asked", type: multipleSelection, options: [{ id: before, name: "before", colour: blue }, { id: after, name: "after", colour: green }, { id: damage, name: "damage", colour: red }] }
  - { id: needs, name: "Who can do it", type: relation, target: 9dctclyv5dh2ehsimj2nh393n }
  - { id: urgency, name: "Urgency", type: selection, options: [{ id: today, name: "Today", colour: red }, { id: this-week, name: "This week", colour: orange }, { id: planned, name: "Planned" }] }
  - { id: screen, name: "Done on", type: link }
views:
  - { id: all-kinds, name: "All kinds", columns: [{ property: name, width: 240, calculate: count-all }, { property: steps, calculate: sum }, { property: minutes, calculate: range }, { property: photos }, { property: needs }, { property: urgency, calculate: count-unique }, { property: screen }], sorts: [{ property: minutes, direction: descending }] }
  - { id: with-photos, name: "With photos", columns: [{ property: name, width: 240, calculate: count-all }, { property: photos }, { property: needs }], filter: [{ property: photos, operator: is-not-empty }] }
rows:
  - { id: exchange, cells: [{ property: name, text: "Meter exchange" }, { property: steps, number: 9 }, { property: minutes, number: 45 }, { property: photos, options: [{ option: before }, { option: after }] }, { property: needs, rows: [{ row: anouk }, { row: samira }, { row: tom }, { row: fenna }] }, { property: urgency, option: planned }, { property: screen, item: hkop4omqndrwpxiwzz1d3bor2 }] }
  - { id: silent, cells: [{ property: name, text: "Check of a silent meter" }, { property: steps, number: 5 }, { property: minutes, number: 20 }, { property: photos, options: [{ option: before }] }, { property: needs, rows: [{ row: anouk }, { row: samira }, { row: fenna }] }, { property: urgency, option: this-week }, { property: screen, item: zjddtkd9b9qp7l7hcwgqg1ayh }] }
  - { id: new-connection, cells: [{ property: name, text: "New connection" }, { property: steps, number: 12 }, { property: minutes, number: 120 }, { property: photos, options: [{ option: before }, { option: after }] }, { property: needs, rows: [{ row: anouk }, { row: lucas }, { row: fenna }] }, { property: urgency, option: planned }, { property: screen, item: hkop4omqndrwpxiwzz1d3bor2 }] }
  - { id: cable-fault, cells: [{ property: name, text: "Cable fault repair" }, { property: steps, number: 8 }, { property: minutes, number: 180 }, { property: photos, options: [{ option: damage }, { option: after }] }, { property: needs, rows: [{ row: bram }, { row: tom }] }, { property: urgency, option: today }, { property: screen, item: zjddtkd9b9qp7l7hcwgqg1ayh }] }
  - { id: transformer, cells: [{ property: name, text: "Transformer inspection" }, { property: steps, number: 6 }, { property: minutes, number: 60 }, { property: photos, options: [{ option: damage }] }, { property: needs, rows: [{ row: bram }, { row: lucas }] }, { property: urgency, option: this-week }, { property: screen, item: zjddtkd9b9qp7l7hcwgqg1ayh }] }
