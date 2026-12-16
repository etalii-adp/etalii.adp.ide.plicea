# Shared settings of this folder. Committed with the project.
id: hkop4omqndrwpxiwzz1d3bor2
name: "Steps"
kind: adp/web-page@0.0.1
from: "Design system @ develop"
components: ["Header", "Card grid", "Map", "Form", "Table", "Footer"]
sections:
  - { id: 7s1704pwneym2is3ialytp08z, name: "Header", type: nav, binding: "Static", refresh: "On load" }
  - { id: 6y876pygo22vgbqiq7kid04pz, name: "Heading", type: title, binding: "Planning day / Visit", refresh: "When the visit is opened" }
  - { id: atz7w65wd1kwknk9hx9ukiq6u, name: "Steps", type: form, binding: "Planning day / Steps", refresh: "Live" }
  - { id: 08pfwuyp3z7h7da9blbpnyqaq, name: "Footer", type: footer, binding: "Static", refresh: "On load" }
