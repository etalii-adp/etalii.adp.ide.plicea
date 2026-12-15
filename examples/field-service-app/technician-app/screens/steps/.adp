# Shared settings of this folder. Committed with the project.
id: hkop4omqndrwpxiwzz1d3bor2
name: "Steps"
kind: adp/web-page@0.0.1
from: "Design system @ develop"
components: ["Header", "Card grid", "Map", "Form", "Table", "Footer"]
sections:
  - { id: header, name: "Header", type: nav, binding: "Static", refresh: "On load" }
  - { id: heading, name: "Heading", type: title, binding: "Planning day / Visit", refresh: "When the visit is opened" }
  - { id: steps, name: "Steps", type: form, binding: "Planning day / Steps", refresh: "Live" }
  - { id: footer, name: "Footer", type: footer, binding: "Static", refresh: "On load" }
