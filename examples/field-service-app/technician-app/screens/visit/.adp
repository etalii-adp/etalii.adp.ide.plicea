# Shared settings of this folder. Committed with the project.
id: zjddtkd9b9qp7l7hcwgqg1ayh
name: "Visit"
kind: adp/web-page@0.0.1
from: "Design system @ develop"
components: ["Header", "Card grid", "Map", "Form", "Table", "Footer"]
sections:
  - { id: bhyucjzrwl0uidj3ylc6w6013, name: "Header", type: nav, binding: "Static", refresh: "On load" }
  - { id: 1884idc9h7v6nrxw3ndhnc6dk, name: "Heading", type: title, binding: "Planning day / Visit", refresh: "When the visit is opened" }
  - { id: 0sn6vuybpbvyja84fpjgplqvi, name: "Where", type: map, binding: "Out in the field / Today's visits", refresh: "When the visit is opened" }
  - { id: 9zoh1ikwvri32jm4bce9se5p0, name: "What it needs", type: cards, binding: "Knowledge / Kinds of visit", refresh: "When the visit is opened" }
  - { id: eamsgb1qvclupbb78kanm3wtb, name: "Footer", type: footer, binding: "Static", refresh: "On load" }
