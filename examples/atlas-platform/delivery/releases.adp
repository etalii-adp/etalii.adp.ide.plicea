id: 9k9gy7rmnio59la2z1klawthc
name: "Releases"
kind: adp/knowledge-designer@0.0.1
properties:
  - { id: name, name: "Release", type: text, title: true }
  - { id: date, name: "Date", type: date }
  - { id: state, name: "State", type: selection, options: [{ id: released, name: "Released", colour: green }, { id: in-progress, name: "In progress", colour: blue }, { id: planned, name: "Planned" }] }
  - { id: brings, name: "Brings", type: text }
  - { id: after, name: "Comes after", type: relation }
  - { id: checked, name: "Checked with", type: link }
  - { id: through, name: "Goes out through", type: link }
views:
  - { id: all-releases, name: "All releases", columns: [{ property: name, calculate: count-all }, { property: date, calculate: date-range }, { property: state, calculate: count-unique }, { property: brings, width: 360, wrap: true }], sorts: [{ property: date }] }
  - { id: to-come, name: "Still to come", columns: [{ property: name, calculate: count-all }, { property: date, calculate: earliest }, { property: state, calculate: count-unique }, { property: brings, width: 360, wrap: true }], sorts: [{ property: date }], filter: [{ property: state, operator: is-not, option: released }] }
rows:
  - { id: r-0-7, cells: [{ property: name, text: "0.7.0" }, { property: date, date: "2026-09-22" }, { property: state, option: released }, { property: brings, text: "Smart meter readings in Bronze, and the first dashboard" }, { property: checked, item: 9dkq7y9joxr7brzyevcz9l0p6 }] }
  - { id: r-0-8, cells: [{ property: name, text: "0.8.0" }, { property: date, date: "2026-11-10" }, { property: state, option: released }, { property: brings, text: "The release pipelines to staging and production" }, { property: after, rows: [{ row: r-0-7 }] }, { property: checked, item: 9dkq7y9joxr7brzyevcz9l0p6 }, { property: through, item: 8cbhy6xl3l7pgfymg6tqmq2gj }] }
  - { id: r-0-9, cells: [{ property: name, text: "0.9.0" }, { property: date, date: "2026-12-15" }, { property: state, option: in-progress }, { property: brings, text: "The outage map, tariff classes and a load forecast that is tested against 2025" }, { property: after, rows: [{ row: r-0-8 }] }, { property: checked, item: 9dkq7y9joxr7brzyevcz9l0p6 }, { property: through, item: 8cbhy6xl3l7pgfymg6tqmq2gj }] }
  - { id: r-1-0, cells: [{ property: name, text: "1.0.0" }, { property: date, date: "2027-02-16" }, { property: state, option: planned }, { property: brings, text: "Customers report an outage themselves, and an agent sorts what comes in" }, { property: after, rows: [{ row: r-0-9 }] }] }
