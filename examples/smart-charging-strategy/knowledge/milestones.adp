id: 6ya0hsyna514n8p8mr5y4ljwy
name: "Milestones"
kind: adp/knowledge-designer@0.0.1
properties:
  - { id: name, name: "Name", type: text, title: true }
  - { id: date, name: "Date", type: date }
  - { id: state, name: "State", type: selection, options: [{ id: done, name: "Done", colour: green }, { id: planned, name: "Planned", colour: blue }, { id: at-risk, name: "At risk", colour: red }] }
  - { id: needs, name: "Needs", type: relation, target: 8vdb0e4m7x1wc95d6ic54funu }
  - { id: owner, name: "Owner", type: relation, target: 8cgx17v7s58v12vv0tdqyv5fv }
  - { id: after, name: "Comes after", type: relation }
  - { id: planned, name: "Planned in", type: link }
views:
  - { id: all-milestones, name: "All milestones", columns: [{ property: name, calculate: count-all }, { property: date }, { property: state, calculate: count-unique }], sorts: [{ property: date }] }
  - { id: at-risk, name: "At risk", columns: [{ property: name, calculate: count-all }, { property: date }, { property: state, calculate: count-unique }], filter: [{ property: state, operator: is, option: at-risk }] }
rows:
  - { id: go, cells: [{ property: name, text: "Decision to go" }, { property: date, date: "2026-12-01" }, { property: state, option: done }, { property: owner, rows: [{ row: operator }] }, { property: planned, item: 6zpwr0v5jl80kf2y0nms439sz }] }
  - { id: pilot, cells: [{ property: name, text: "Pilot starts" }, { property: date, date: "2027-05-01" }, { property: state, option: planned }, { property: needs, rows: [{ row: smart-charging }, { row: smart-meters }] }, { property: owner, rows: [{ row: operator }, { row: charge-points }] }, { property: after, rows: [{ row: go }] }, { property: planned, item: 83vpel7ngqzz6hu3r20qyb4ya }] }
  - { id: tariff, cells: [{ property: name, text: "Tariff by the hour approved" }, { property: date, date: "2027-04-01" }, { property: state, option: at-risk }, { property: needs, rows: [{ row: dynamic-tariffs }] }, { property: owner, rows: [{ row: regulator }] }, { property: after, rows: [{ row: go }] }, { property: planned, item: dgzx32t3uemb8gyxi0q513wcg }] }
  - { id: default, cells: [{ property: name, text: "Smart by default" }, { property: date, date: "2027-10-01" }, { property: state, option: planned }, { property: needs, rows: [{ row: smart-charging }, { row: dynamic-tariffs }] }, { property: owner, rows: [{ row: operator }] }, { property: after, rows: [{ row: pilot }, { row: tariff }] }, { property: planned, item: 83vpel7ngqzz6hu3r20qyb4ya }] }
