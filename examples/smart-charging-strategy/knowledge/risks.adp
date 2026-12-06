id: cj8pkwig2c0z648oyjl1ljawa
name: "Risks"
kind: adp/knowledge-designer@0.0.1
properties:
  - { id: name, name: "Name", type: text, title: true }
  - { id: severity, name: "Severity", type: selection, options: [{ id: high, name: "High", colour: red }, { id: medium, name: "Medium", colour: orange }, { id: low, name: "Low" }] }
  - { id: chance, name: "Chance in 5", type: number }
  - { id: threatens, name: "Threatens", type: relation, target: 6ya0hsyna514n8p8mr5y4ljwy }
  - { id: about, name: "About", type: relation, target: 8vdb0e4m7x1wc95d6ic54funu }
  - { id: handled, name: "Handled", type: checkbox }
  - { id: seen, name: "Seen in", type: link }
views:
  - { id: all-risks, name: "All risks", columns: [{ property: name, calculate: count-all }, { property: severity, calculate: count-unique }, { property: chance, calculate: range }, { property: threatens }, { property: about }, { property: handled, calculate: count-not-empty }], sorts: [{ property: chance, direction: descending }] }
  - { id: open, name: "Open", columns: [{ property: name, calculate: count-all }, { property: severity, calculate: count-unique }, { property: chance, calculate: range }, { property: threatens }, { property: about }, { property: handled, calculate: count-not-empty }], filter: [{ property: handled, operator: is-not-checked }] }
  - { id: high, name: "High", columns: [{ property: name, calculate: count-all }, { property: severity, calculate: count-unique }, { property: chance, calculate: range }, { property: threatens }, { property: about }, { property: handled, calculate: count-not-empty }], filter: [{ property: severity, operator: is, option: high }] }
rows:
  - { id: no-tariff, cells: [{ property: name, text: "The regulator does not approve a tariff by the hour" }, { property: severity, option: high }, { property: chance, number: 2 }, { property: threatens, rows: [{ row: tariff }, { row: default }] }, { property: about, rows: [{ row: dynamic-tariffs }] }, { property: seen, item: dgzx32t3uemb8gyxi0q513wcg }] }
  - { id: rebound, cells: [{ property: name, text: "Every car starts charging at midnight" }, { property: severity, option: high }, { property: chance, number: 3 }, { property: threatens, rows: [{ row: default }] }, { property: about, rows: [{ row: smart-charging }] }, { property: handled, checked: true }, { property: seen, item: 1wmsgfsbbhtks529ck3iaylv3 }] }
  - { id: too-few, cells: [{ property: name, text: "Too few drivers join the pilot" }, { property: severity, option: medium }, { property: chance, number: 3 }, { property: threatens, rows: [{ row: pilot }] }, { property: about, rows: [{ row: smart-charging }] }, { property: seen, item: 83vpel7ngqzz6hu3r20qyb4ya }] }
  - { id: hype, cells: [{ property: name, text: "Vehicle-to-grid is promised before it works" }, { property: severity, option: low }, { property: chance, number: 4 }, { property: about, rows: [{ row: vehicle-to-grid }] }, { property: handled, checked: true }, { property: seen, item: 8f9inpyzzp7zkb8kfb305phvn }] }
