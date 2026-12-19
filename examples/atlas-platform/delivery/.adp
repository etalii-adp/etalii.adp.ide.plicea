# Shared settings of this folder. Committed with the project.
id: 9j9ec87b8m5qmi6nprw8efqt0
name: "Delivery"
kind: adp/structure-area@0.0.1
icon: rocket
accepts: [adp/structure-group, adp/knowledge-designer, adp/knowledge-timeline, adp/knowledge-dependency-graph, adp/knowledge-org-structure, adp/process-sankey]
children:
  - { id: 4zazcjyn380diwty3eeqs8zvg, folder: release-pipelines }
  - { id: 3vjasbpo6xcocb0jnk9do62sy, folder: environments }
  - { id: 9k9gy7rmnio59la2z1klawthc, file: releases.adp }
  - { id: 6ej31ceniiduu9oi9gk35lgvy, file: release-work.adp }
  - { id: k2wmtdojl1sp7i94kd0twq1tq, file: platform-roadmap.tml, name: "Platform roadmap", kind: adp/knowledge-timeline@0.0.1 }
  - { id: kyw2mnnpmogrnv8bo90dqvh1a, file: release-dependencies.dgr, name: "Release dependencies", kind: adp/knowledge-dependency-graph@0.0.1 }
  - { id: 5rq0wkv8n3hda1yt7ue2mgo6j, file: teams.org.json, name: "Teams", kind: adp/knowledge-org-structure@0.0.1 }
  - { id: 44y9ifknh0entujdu0az09346, file: platform-budget.skv, name: "Platform budget", kind: adp/process-sankey@0.0.1 }
canvas:
  - { from: kyw2mnnpmogrnv8bo90dqvh1a, to: k2wmtdojl1sp7i94kd0twq1tq }
  - { from: 4zazcjyn380diwty3eeqs8zvg, to: 3vjasbpo6xcocb0jnk9do62sy }
  - { from: 6ej31ceniiduu9oi9gk35lgvy, to: 9k9gy7rmnio59la2z1klawthc }
