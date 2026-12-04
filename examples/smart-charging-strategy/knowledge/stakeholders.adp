id: 8cgx17v7s58v12vv0tdqyv5fv
name: "Stakeholders"
kind: adp/knowledge-designer@0.0.1
properties:
  - { id: name, name: "Name", type: text, title: true }
  - { id: role, name: "Role", type: selection, options: [{ id: decides, name: "Decides", colour: red }, { id: builds, name: "Builds", colour: blue }, { id: is-asked, name: "Is asked" }] }
  - { id: wants, name: "Wants", type: text }
  - { id: where, name: "Their part in", type: link }
views:
  - { id: everyone, name: "Everyone", columns: [{ property: name, calculate: count-all }, { property: role, calculate: count-unique }] }
  - { id: who-decides, name: "Who decides", columns: [{ property: name, calculate: count-all }, { property: role, calculate: count-unique }], filter: [{ property: role, operator: is, option: decides }] }
rows:
  - { id: operator, cells: [{ property: name, text: "The grid operator" }, { property: role, option: decides }, { property: wants, text: "No street over its capacity, without digging up every street" }, { property: where, item: e1fx07128nf05ikycjfls0elp }] }
  - { id: regulator, cells: [{ property: name, text: "The regulator" }, { property: role, option: decides }, { property: wants, text: "Tariffs every household can follow" }, { property: where, item: dgzx32t3uemb8gyxi0q513wcg }] }
  - { id: supplier, cells: [{ property: name, text: "Energy suppliers" }, { property: role, option: builds }, { property: wants, text: "A tariff that sells" }, { property: where, item: e1fx07128nf05ikycjfls0elp }] }
  - { id: charge-points, cells: [{ property: name, text: "Charge point operators" }, { property: role, option: builds }, { property: wants, text: "One signal to follow for every street" }, { property: where, item: dgzx32t3uemb8gyxi0q513wcg }] }
  - { id: drivers, cells: [{ property: name, text: "Drivers" }, { property: role, option: is-asked }, { property: wants, text: "A full battery in the morning" }, { property: where, item: 32j9m7wcwxkj930yi065jviin }] }
