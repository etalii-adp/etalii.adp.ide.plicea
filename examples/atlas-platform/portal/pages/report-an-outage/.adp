# Shared settings of this folder. Committed with the project.
id: 4mtp71z2p1fiu94h7d2nmu7kl
name: "Report an outage"
kind: adp/web-page@0.0.1
from: "Design system @ develop"
components: ["Header", "Card grid", "Map", "Chart", "Form", "Table", "Footer", "Live outage map"]
sections:
  - { id: header, name: "Header", type: nav, binding: "Static", refresh: "On load" }
  - { id: heading, name: "Heading", type: title, binding: "Static", refresh: "On load" }
  - { id: form, name: "Form", type: form, binding: "Static", refresh: "On load" }
  - { id: footer, name: "Footer", type: footer, binding: "Static", refresh: "On load" }
