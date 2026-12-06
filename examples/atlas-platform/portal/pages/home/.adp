# Shared settings of this folder. Committed with the project.
id: 0zqjsr2fe75sn170ak47vidiq
name: "Home"
kind: adp/web-page@0.0.1
from: "Design system @ develop"
components: ["Header", "Card grid", "Map", "Chart", "Form", "Table", "Footer", "Live outage map"]
sections:
  - { id: header, name: "Header", type: nav, binding: "Static", refresh: "On load" }
  - { id: hero, name: "Hero", type: hero, binding: "Static", refresh: "On load" }
  - { id: cards, name: "Card grid", type: cards, binding: "Data analysis / Outage heatmap", refresh: "On load" }
  - { id: footer, name: "Footer", type: footer, binding: "Static", refresh: "On load" }
