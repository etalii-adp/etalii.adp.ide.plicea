# Shared settings of this folder. Committed with the project.
id: 22gpdoyspm8bmqdgq4b9ntd4l
name: "Planning"
kind: adp/web-page@0.0.1
from: "Design system @ develop"
components: ["Header", "Card grid", "Map", "Form", "Table", "Footer"]
sections:
  - { id: header, name: "Header", type: nav, binding: "Static", refresh: "On load" }
  - { id: heading, name: "Heading", type: title, binding: "Planning day", refresh: "When the day is opened" }
  - { id: waiting, name: "Waiting to be sent", type: cards, binding: "Sync queue", refresh: "Live" }
  - { id: visits, name: "Visits", type: table, binding: "Planning day / Visits", refresh: "When the day is opened" }
  - { id: footer, name: "Footer", type: footer, binding: "Static", refresh: "On load" }
