id: onme8rvew23ifu7wir5swtjf3
name: "Risks in the field"
kind: adp/knowledge-designer@0.0.1
properties:
  - { id: name, name: "Name", type: text, title: true }
  - { id: severity, name: "Severity", type: selection, options: [{ id: high, name: "High", colour: red }, { id: medium, name: "Medium", colour: orange }, { id: low, name: "Low" }] }
  - { id: chance, name: "Chance in 5", type: number }
  - { id: kind, name: "During", type: relation, target: y1k38w6ql22x1et8to2hahpmf }
  - { id: owner, name: "Owner", type: relation, target: 9dctclyv5dh2ehsimj2nh393n }
  - { id: handled, name: "Handled", type: checkbox }
  - { id: seen, name: "Seen in", type: link }
views:
  - { id: all-risks, name: "All risks", columns: [{ property: name, width: 280, calculate: count-all }, { property: severity, calculate: count-unique }, { property: chance, calculate: range }, { property: kind }, { property: owner }, { property: handled, calculate: count-not-empty }], sorts: [{ property: chance, direction: descending }] }
  - { id: open, name: "Open", columns: [{ property: name, width: 280, calculate: count-all }, { property: severity, calculate: count-unique }, { property: chance, calculate: range }, { property: owner }], filter: [{ property: handled, operator: is-not-checked }] }
rows:
  - { id: no-signal, cells: [{ property: name, text: "No signal in the cellar" }, { property: severity, option: high }, { property: chance, number: 5 }, { property: kind, rows: [{ row: exchange }, { row: silent }] }, { property: owner, rows: [{ row: jonas }] }, { property: handled, checked: true }, { property: seen, item: 4kwl9l9b6i531hipb80q90kgy }] }
  - { id: wrong-part, cells: [{ property: name, text: "The van lacks the part the visit needs" }, { property: severity, option: high }, { property: chance, number: 3 }, { property: kind, rows: [{ row: exchange }, { row: new-connection }] }, { property: owner, rows: [{ row: jonas }] }, { property: seen, item: pvz62al43m1zt8po04zkm2xtf }] }
  - { id: lost-work, cells: [{ property: name, text: "Closed visits lost when the app is closed" }, { property: severity, option: high }, { property: chance, number: 2 }, { property: kind, rows: [{ row: exchange }, { row: silent }, { row: new-connection }] }, { property: owner, rows: [{ row: anouk }] }, { property: handled, checked: true }, { property: seen, item: h6r8j5fg162olifsw4zede0yd }] }
  - { id: disputed, cells: [{ property: name, text: "A customer disputes the reading" }, { property: severity, option: medium }, { property: chance, number: 3 }, { property: kind, rows: [{ row: exchange }] }, { property: owner, rows: [{ row: samira }] }, { property: seen, item: myj7nn4gie2sox4ujckmmi7pl }] }
  - { id: gloves, cells: [{ property: name, text: "Screens cannot be used with gloves on" }, { property: severity, option: medium }, { property: chance, number: 4 }, { property: kind, rows: [{ row: cable-fault }, { row: transformer }] }, { property: owner, rows: [{ row: bram }] }, { property: seen, item: o2hha3xqlpbgje0pukronkd32 }] }
  - { id: storm, cells: [{ property: name, text: "A storm sends every crew out at once" }, { property: severity, option: low }, { property: chance, number: 1 }, { property: kind, rows: [{ row: cable-fault }] }, { property: owner, rows: [{ row: jonas }] }, { property: seen, item: dt25g37p2ui2gv3ngkh3fe89f }] }
