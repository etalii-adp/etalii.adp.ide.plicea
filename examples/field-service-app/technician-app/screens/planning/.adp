# Shared settings of this folder. Committed with the project.
id: 22gpdoyspm8bmqdgq4b9ntd4l
name: "Planning"
kind: adp/web-page@0.0.1
from: "Design system @ develop"
components: ["Header", "Card grid", "Map", "Form", "Table", "Footer"]
sections:
  - { id: 0dybvegybr1m50wix8fy3qh4s, name: "Header", type: nav, binding: "Static", refresh: "On load" }
  - { id: 4lhi26mg1jkny30poivvnbkcf, name: "Heading", type: title, binding: "Planning day", refresh: "When the day is opened" }
  - { id: 7yd9n9pxlw9soofc8jubf8dbw, name: "Waiting to be sent", type: cards, binding: "Sync queue", refresh: "Live" }
  - { id: 0b4ehde8k5qtk1rnenkv5e17q, name: "Visits", type: table, binding: "Planning day / Visits", refresh: "When the day is opened" }
  - { id: 7990857fju7gqh7xczx63vle4, name: "Footer", type: footer, binding: "Static", refresh: "On load" }
