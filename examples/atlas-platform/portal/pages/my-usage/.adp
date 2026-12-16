# Shared settings of this folder. Committed with the project.
id: cl8uqyguq8lbwewutfyyi33ae
name: "My usage"
kind: adp/web-page@0.0.1
from: "Design system @ develop"
components: ["Header", "Card grid", "Map", "Chart", "Form", "Table", "Footer", "Live outage map"]
sections:
  - { id: e21gnemga42w3x7jslqn7vztz, name: "Header", type: nav, binding: "Static", refresh: "On load" }
  - { id: evq2e5ppa4ij51c38gfanbf02, name: "Heading", type: title, binding: "Static", refresh: "On load" }
  - { id: 0atrgoajgbteory0l0lei9j8a, name: "Chart", type: chart, binding: "Data analysis / Outage heatmap", refresh: "On load" }
  - { id: 6aouki5u8qtusn82xogk0j0ea, name: "Card grid", type: cards, binding: "Data analysis / Outage heatmap", refresh: "On load" }
  - { id: 3mfubyar5hl3lgnbqv7jae6kx, name: "Footer", type: footer, binding: "Static", refresh: "On load" }
