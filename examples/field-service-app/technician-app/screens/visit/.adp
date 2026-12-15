# Shared settings of this folder. Committed with the project.
id: zjddtkd9b9qp7l7hcwgqg1ayh
name: "Visit"
kind: adp/web-page@0.0.1
from: "Design system @ develop"
components: ["Header", "Card grid", "Map", "Form", "Table", "Footer"]
sections:
  - { id: header, name: "Header", type: nav, binding: "Static", refresh: "On load" }
  - { id: heading, name: "Heading", type: title, binding: "Planning day / Visit", refresh: "When the visit is opened" }
  - { id: where, name: "Where", type: map, binding: "Out in the field / Today's visits", refresh: "When the visit is opened" }
  - { id: needs, name: "What it needs", type: cards, binding: "Knowledge / Kinds of visit", refresh: "When the visit is opened" }
  - { id: footer, name: "Footer", type: footer, binding: "Static", refresh: "On load" }
