id: h6r8j5fg162olifsw4zede0yd
name: "When a part stops"
kind: adp/knowledge-cascading-dependency-graph@0.0.1
elements:
  - { id: network, name: "Mobile network", x: 0, y: 0, knockout: 25 }
  - { id: identity, name: "Sign-in of the Atlas Platform", x: 0, y: 160, knockout: 25, critical: true }
  - { id: alerts, name: "Atlas alerts for silent meters", x: 0, y: 320, knockout: 25 }
  - { id: maps, name: "Map tiles", x: 0, y: 480, knockout: 25 }
  - { id: 6qsrmh43j3, name: "Planning service", x: 240, y: 160, knockout: 25, critical: true }
  - { id: nia8lswjcm, name: "Sync queue", x: 240, y: 0, knockout: 50, warning: 80 }
  - { id: store, name: "Store on the device", x: 240, y: 320, knockout: 50 }
  - { id: planning, name: "Planning screen", x: 480, y: 160, knockout: 25, warning: 70 }
  - { id: visit, name: "Visit screen", x: 480, y: 320, knockout: 25, warning: 70 }
  - { id: route, name: "Route of the day", x: 480, y: 480, knockout: 25 }
  - { id: planners, name: "Planners see closed visits", x: 720, y: 0, knockout: 25, warning: 60 }
  - { id: technician, name: "Technician closes a visit", x: 720, y: 320, knockout: 25, warning: 60 }
dependencies:
  - { id: d1, from: network, to: nia8lswjcm }
  - { id: d2, from: identity, to: 6qsrmh43j3 }
  - { id: d3, from: alerts, to: 6qsrmh43j3 }
  - { id: d4, from: 6qsrmh43j3, to: store }
  - { id: d5, from: store, to: planning }
  - { id: d6, from: store, to: visit }
  - { id: d7, from: maps, to: route }
  - { id: d8, from: store, to: route }
  - { id: d9, from: nia8lswjcm, to: planners }
  - { id: d10, from: 6qsrmh43j3, to: planners }
  - { id: d11, from: planning, to: technician }
  - { id: d12, from: visit, to: technician }
  - { id: d13, from: store, to: nia8lswjcm }
