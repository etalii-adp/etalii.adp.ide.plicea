id: 8vdb0e4m7x1wc95d6ic54funu
name: "Technologies"
kind: adp/knowledge-designer@0.0.1
properties:
  - { id: name, name: "Name", type: text, title: true }
  - { id: maturity, name: "Maturity", type: selection, options: [{ id: emerging, name: "Emerging", colour: purple }, { id: at-the-peak, name: "At the peak", colour: yellow }, { id: in-the-trough, name: "In the trough" }, { id: on-the-slope, name: "On the slope", colour: orange }, { id: proven, name: "Proven", colour: green }] }
  - { id: tags, name: "Tags", type: multipleSelection, options: [{ id: vehicle, name: "vehicle", colour: blue }, { id: grid, name: "grid", colour: teal }, { id: market, name: "market", colour: orange }, { id: data, name: "data", colour: purple }] }
  - { id: since, name: "Since", type: number }
  - { id: chosen, name: "In the strategy", type: checkbox }
  - { id: owner, name: "Owner", type: relation, target: 8cgx17v7s58v12vv0tdqyv5fv }
  - { id: shown, name: "Shown in", type: link }
views:
  - { id: all-technologies, name: "All technologies", columns: [{ property: name, calculate: count-all }, { property: maturity, calculate: count-unique }, { property: tags, calculate: count-unique }, { property: since, calculate: range }, { property: chosen, calculate: count-not-empty }] }
  - { id: in-the-strategy, name: "In the strategy", columns: [{ property: name, calculate: count-all }, { property: maturity, calculate: count-unique }, { property: tags, calculate: count-unique }, { property: since, calculate: range }, { property: chosen, calculate: count-not-empty }], sorts: [{ property: since }], filter: [{ property: chosen, operator: is-checked }] }
  - { id: by-maturity, name: "By maturity", columns: [{ property: name, calculate: count-all }, { property: maturity, calculate: count-unique }, { property: tags, calculate: count-unique }, { property: since, calculate: range }, { property: chosen, calculate: count-not-empty }, { property: owner, visible: false }], sorts: [{ property: maturity }] }
rows:
  - { id: smart-charging, cells: [{ property: name, text: "Smart charging" }, { property: maturity, option: on-the-slope }, { property: tags, options: [{ option: vehicle }, { option: grid }] }, { property: since, number: 2018 }, { property: chosen, checked: true }, { property: owner, rows: [{ row: operator }] }, { property: shown, item: 4b45yc0pbvy1clhrchswqvaky }] }
  - { id: dynamic-tariffs, cells: [{ property: name, text: "Dynamic tariffs" }, { property: maturity, option: on-the-slope }, { property: tags, options: [{ option: market }] }, { property: since, number: 2019 }, { property: chosen, checked: true }, { property: owner, rows: [{ row: supplier }] }, { property: shown, item: 4b45yc0pbvy1clhrchswqvaky }] }
  - { id: smart-meters, cells: [{ property: name, text: "Smart meters" }, { property: maturity, option: proven }, { property: tags, options: [{ option: grid }, { option: data }] }, { property: since, number: 2012 }, { property: chosen, checked: true }, { property: owner, rows: [{ row: operator }] }, { property: shown, item: 4b45yc0pbvy1clhrchswqvaky }] }
  - { id: flexibility-markets, cells: [{ property: name, text: "Flexibility markets" }, { property: maturity, option: in-the-trough }, { property: tags, options: [{ option: market }, { option: grid }] }, { property: since, number: 2021 }, { property: chosen, checked: true }, { property: owner, rows: [{ row: operator }] }, { property: shown, item: e1fx07128nf05ikycjfls0elp }] }
  - { id: vehicle-to-grid, cells: [{ property: name, text: "Vehicle-to-grid" }, { property: maturity, option: at-the-peak }, { property: tags, options: [{ option: vehicle }, { option: grid }] }, { property: since, number: 2022 }, { property: owner, rows: [{ row: charge-points }] }, { property: shown, item: 8f9inpyzzp7zkb8kfb305phvn }] }
  - { id: batteries, cells: [{ property: name, text: "Neighbourhood batteries" }, { property: maturity, option: at-the-peak }, { property: tags, options: [{ option: grid }] }, { property: since, number: 2023 }, { property: owner, rows: [{ row: operator }] }, { property: shown, item: 4b45yc0pbvy1clhrchswqvaky }] }
  - { id: forecasting, cells: [{ property: name, text: "AI load forecasting" }, { property: maturity, option: emerging }, { property: tags, options: [{ option: data }, { option: grid }] }, { property: since, number: 2024 }, { property: owner, rows: [{ row: operator }] }, { property: shown, item: 8f9inpyzzp7zkb8kfb305phvn }] }
  - { id: hydrogen, cells: [{ property: name, text: "Hydrogen for home heating" }, { property: maturity, option: in-the-trough }, { property: tags, options: [{ option: grid }] }, { property: since, number: 2019 }, { property: shown, item: 8f9inpyzzp7zkb8kfb305phvn }] }
