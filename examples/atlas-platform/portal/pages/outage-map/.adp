# Shared settings of this folder. Committed with the project.
id: ewqw6tekuj0q0bd45boi3yhz4
name: "Outage map"
kind: adp/web-page@0.0.1
from: "Design system @ develop"
components: ["Header", "Card grid", "Map", "Chart", "Form", "Table", "Footer", "Live outage map"]
sections:
  - { id: 9htc2trfh1nv3d4td870g4i7a, name: "Header", type: nav, binding: "Static", refresh: "On load" }
  - { id: ert8caa0ms4ilhzd5fx7tq96r, name: "Heading", type: title, binding: "Static", refresh: "On load" }
  - { id: 9zfus4uoehsefqblru49x3fg6, name: "Live outage map", type: map, component: 38949x0itgc1vihp3jkdw4jlt, binding: "None", refresh: "Every 60 s", unbound: true }
  - { id: 0pyaznfnuushce60mg42gvqq7, name: "Table", type: table, binding: "Data analysis / Outage heatmap", refresh: "Every 60 s" }
  - { id: 59v39jb522lubfnvm6xxv67oe, name: "Footer", type: footer, binding: "Static", refresh: "On load" }
