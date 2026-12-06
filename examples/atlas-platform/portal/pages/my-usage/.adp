# Shared settings of this folder. Committed with the project.
id: cl8uqyguq8lbwewutfyyi33ae
name: "My usage"
kind: adp/web-page@0.0.1
from: "Design system @ develop"
components: ["Header", "Card grid", "Map", "Chart", "Form", "Table", "Footer", "Live outage map"]
sections:
  - { id: header, name: "Header", type: nav, binding: "Static", refresh: "On load" }
  - { id: heading, name: "Heading", type: title, binding: "Static", refresh: "On load" }
  - { id: chart, name: "Chart", type: chart, binding: "Data analysis / Outage heatmap", refresh: "On load" }
  - { id: cards, name: "Card grid", type: cards, binding: "Data analysis / Outage heatmap", refresh: "On load" }
  - { id: footer, name: "Footer", type: footer, binding: "Static", refresh: "On load" }
