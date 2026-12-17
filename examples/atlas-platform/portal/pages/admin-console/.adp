# Shared settings of this folder. Committed with the project.
id: 64wjzala3h1yqpm6u9buwgrtv
name: "Admin console"
kind: adp/web-page@0.0.1
from: "Design system @ develop"
components: ["Header", "Card grid", "Map", "Chart", "Form", "Table", "Footer", "Live outage map"]
sections:
  - { id: 8qmspladgcpamj2npymppyhr4, name: "Header", type: nav, binding: "Static", refresh: "On load" }
  - { id: 40d2e9hmx66693272k6i5d30h, name: "Heading", type: title, binding: "Static", refresh: "On load" }
  - { id: 7kpxndpix3t1kmzfkb64t72v5, name: "Table", type: table, binding: "Data analysis / Outage heatmap", refresh: "Every 60 s" }
  - { id: 0gzz3k1nzre1kp1a6rw5mb80y, name: "Footer", type: footer, binding: "Static", refresh: "On load" }
