# Shared settings of this folder. Committed with the project.
id: ewqw6tekuj0q0bd45boi3yhz4
name: "Outage map"
kind: adp/web-page@0.0.1
from: "Design system @ develop"
components: ["Header", "Card grid", "Map", "Chart", "Form", "Table", "Footer", "Live outage map"]
sections:
  - { id: header, name: "Header", type: nav, binding: "Static", refresh: "On load" }
  - { id: heading, name: "Heading", type: title, binding: "Static", refresh: "On load" }
  - { id: map, name: "Live outage map", type: map, component: 38949x0itgc1vihp3jkdw4jlt, binding: "None", refresh: "Every 60 s", unbound: true }
  - { id: table, name: "Table", type: table, binding: "Data analysis / Outage heatmap", refresh: "Every 60 s" }
  - { id: footer, name: "Footer", type: footer, binding: "Static", refresh: "On load" }
