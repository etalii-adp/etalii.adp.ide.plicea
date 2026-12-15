id: 9dctclyv5dh2ehsimj2nh393n
name: "Technicians"
kind: adp/knowledge-designer@0.0.1
properties:
  - { id: name, name: "Name", type: text, title: true }
  - { id: crew, name: "Crew", type: selection, options: [{ id: north, name: "North", colour: blue }, { id: east, name: "East", colour: teal }, { id: south, name: "South", colour: orange }, { id: planning, name: "Planning", colour: purple }] }
  - { id: skills, name: "Can do", type: multipleSelection, options: [{ id: meters, name: "meters", colour: blue }, { id: cables, name: "cables", colour: orange }, { id: transformers, name: "transformers", colour: red }, { id: connections, name: "connections", colour: green }] }
  - { id: visits, name: "Visits a day", type: number }
  - { id: pilot, name: "In the pilot", type: checkbox }
  - { id: depot, name: "Starts at", type: text }
  - { id: where, name: "Day shown in", type: link }
views:
  - { id: everyone, name: "Everyone", columns: [{ property: name, width: 220, calculate: count-all }, { property: crew, calculate: count-unique }, { property: skills, calculate: count-unique }, { property: visits, calculate: sum }, { property: pilot, calculate: count-not-empty }, { property: depot }, { property: where }] }
  - { id: by-crew, name: "By crew", columns: [{ property: name, width: 220, calculate: count-all }, { property: skills }, { property: visits, calculate: sum }, { property: pilot, calculate: count-not-empty }], groupBy: crew }
  - { id: pilot-crews, name: "In the pilot", columns: [{ property: name, width: 220, calculate: count-all }, { property: crew, calculate: count-unique }, { property: visits, calculate: sum }], sorts: [{ property: visits, direction: descending }], filter: [{ property: pilot, operator: is-checked }] }
rows:
  - { id: anouk, cells: [{ property: name, text: "Anouk de Vries" }, { property: crew, option: north }, { property: skills, options: [{ option: meters }, { option: connections }] }, { property: visits, number: 7 }, { property: pilot, checked: true }, { property: depot, text: "Depot Lage Weide" }, { property: where, item: gt7gmbrwxl0ks3vtt84ydpyxv }] }
  - { id: bram, cells: [{ property: name, text: "Bram Hoekstra" }, { property: crew, option: north }, { property: skills, options: [{ option: cables }, { option: transformers }] }, { property: visits, number: 4 }, { property: pilot, checked: true }, { property: depot, text: "Depot Lage Weide" }, { property: where, item: gt7gmbrwxl0ks3vtt84ydpyxv }] }
  - { id: samira, cells: [{ property: name, text: "Samira El Amrani" }, { property: crew, option: east }, { property: skills, options: [{ option: meters }] }, { property: visits, number: 9 }, { property: pilot, checked: true }, { property: depot, text: "Depot Rijnsweerd" }, { property: where, item: gt7gmbrwxl0ks3vtt84ydpyxv }] }
  - { id: tom, cells: [{ property: name, text: "Tom Bakker" }, { property: crew, option: east }, { property: skills, options: [{ option: meters }, { option: cables }] }, { property: visits, number: 6 }, { property: depot, text: "Depot Rijnsweerd" }] }
  - { id: lucas, cells: [{ property: name, text: "Lucas Visser" }, { property: crew, option: south }, { property: skills, options: [{ option: transformers }, { option: connections }] }, { property: visits, number: 3 }, { property: depot, text: "Depot Nieuwegein" }, { property: where, item: dt25g37p2ui2gv3ngkh3fe89f }] }
  - { id: fenna, cells: [{ property: name, text: "Fenna Mulder" }, { property: crew, option: south }, { property: skills, options: [{ option: meters }, { option: connections }] }, { property: visits, number: 8 }, { property: depot, text: "Depot Nieuwegein" }] }
  - { id: jonas, cells: [{ property: name, text: "Jonas Weber" }, { property: crew, option: planning }, { property: depot, text: "Office Utrecht" }, { property: where, item: 2n0nwje9y5ob4on3zsrskbsxh }] }
