id: g7prqse2t3zzhqouwqx7jk9rk
name: "Outage impact"
kind: adp/knowledge-cascading-dependency-graph@0.0.1
elements:
  - { id: cloud, name: "Cloud region", x: 0, y: 0, knockout: 25 }
  - { id: identity, name: "Identity and access", x: 0, y: 160, knockout: 25 }
  - { id: customers, name: "Customer sync", x: 0, y: 320, knockout: 25 }
  - { id: telemetry, name: "Telemetry stream", x: 0, y: 480, knockout: 25, critical: true }
  - { id: weather, name: "Weather enrichment", x: 0, y: 640, knockout: 25 }
  - { id: topology, name: "Grid topology", x: 240, y: 0, knockout: 25 }
  - { id: iu0snwkup2, name: "Meter readings to Bronze", x: 240, y: 480, knockout: 50 }
  - { id: graph, name: "Grid knowledge graph", x: 480, y: 0, knockout: 25, warning: 50 }
  - { id: report, name: "Report an outage", x: 480, y: 160, knockout: 25 }
  - { id: usage, name: "My usage", x: 480, y: 320, knockout: 25, warning: 70 }
  - { id: anomaly, name: "Anomaly detection", x: 480, y: 480, knockout: 25 }
  - { id: forecast, name: "Load forecast", x: 480, y: 640, knockout: 25, warning: 60 }
  - { id: map, name: "Live outage map", x: 720, y: 160, knockout: 25, warning: 70 }
  - { id: triage, name: "Outage triage agent", x: 720, y: 320, knockout: 25, warning: 70 }
  - { id: overview, name: "Load forecast overview", x: 720, y: 640, knockout: 25 }
  - { id: admin, name: "Admin console", x: 240, y: 160, knockout: 25 }
dependencies:
  - { id: d1, from: cloud, to: iu0snwkup2 }
  - { id: d2, from: telemetry, to: iu0snwkup2 }
  - { id: d3, from: topology, to: graph }
  - { id: d4, from: iu0snwkup2, to: graph }
  - { id: d5, from: identity, to: report }
  - { id: d6, from: customers, to: report }
  - { id: d7, from: iu0snwkup2, to: usage }
  - { id: d8, from: identity, to: usage }
  - { id: d9, from: customers, to: usage }
  - { id: d10, from: iu0snwkup2, to: anomaly }
  - { id: d11, from: iu0snwkup2, to: forecast }
  - { id: d12, from: weather, to: forecast }
  - { id: d13, from: graph, to: map }
  - { id: d14, from: triage, to: map }
  - { id: d15, from: report, to: map }
  - { id: d16, from: anomaly, to: triage }
  - { id: d17, from: graph, to: triage }
  - { id: d18, from: map, to: triage }
  - { id: d19, from: forecast, to: overview }
  - { id: d20, from: identity, to: admin }
  - { id: d21, from: cloud, to: graph }
