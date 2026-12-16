id: h6r8j5fg162olifsw4zede0yd
name: "When a part stops"
kind: adp/knowledge-cascading-dependency-graph@0.0.1
elements:
  - { id: exktwsrggxfcp21pfeqlcpxu0, name: "Mobile network", x: 0, y: 0, knockout: 25 }
  - { id: 5x9zd6c0htntt0qn5hb6fp6ez, name: "Sign-in of the Atlas Platform", x: 0, y: 160, knockout: 25, critical: true }
  - { id: el473aegnjla55p899njngon2, name: "Atlas alerts for silent meters", x: 0, y: 320, knockout: 25 }
  - { id: 41jtk3xh5efyft52ruo1jjc8r, name: "Map tiles", x: 0, y: 480, knockout: 25 }
  - { id: bc4fsfx5va1vefasbrcar0xnx, name: "Planning service", x: 240, y: 160, knockout: 25, critical: true }
  - { id: 7ci13rg3pjl7ev32rauw2nytq, name: "Sync queue", x: 240, y: 0, knockout: 50, warning: 80 }
  - { id: 2wndqq88vgcy65p25xtwatzx6, name: "Store on the device", x: 240, y: 320, knockout: 50 }
  - { id: e8ocgmdw0algcn9p8dy6moia4, name: "Planning screen", x: 480, y: 160, knockout: 25, warning: 70 }
  - { id: eewa8snb7pe2o9me1cf2zraw8, name: "Visit screen", x: 480, y: 320, knockout: 25, warning: 70 }
  - { id: 1tmjchsjl8b83yp2ifgtbug7v, name: "Route of the day", x: 480, y: 480, knockout: 25 }
  - { id: 83um54zfff7b1e7ayu7771k6j, name: "Planners see closed visits", x: 720, y: 0, knockout: 25, warning: 60 }
  - { id: 7dasac2x5xr5clfuuv0hvk7au, name: "Technician closes a visit", x: 720, y: 320, knockout: 25, warning: 60 }
dependencies:
  - { id: apd412le5obo0ot5ubnhej97i, from: exktwsrggxfcp21pfeqlcpxu0, to: 7ci13rg3pjl7ev32rauw2nytq }
  - { id: 7is8h75at0f2iu0sjl06m5grc, from: 5x9zd6c0htntt0qn5hb6fp6ez, to: bc4fsfx5va1vefasbrcar0xnx }
  - { id: dzvygrajkorl2yyc5d2pk76z4, from: el473aegnjla55p899njngon2, to: bc4fsfx5va1vefasbrcar0xnx }
  - { id: 0m9vn8u54h67u20ec6iu7ookd, from: bc4fsfx5va1vefasbrcar0xnx, to: 2wndqq88vgcy65p25xtwatzx6 }
  - { id: bmuyogbbn3d7t4o23mf3ydc10, from: 2wndqq88vgcy65p25xtwatzx6, to: e8ocgmdw0algcn9p8dy6moia4 }
  - { id: 3w7lkyfo14ssplzu4norhsnnv, from: 2wndqq88vgcy65p25xtwatzx6, to: eewa8snb7pe2o9me1cf2zraw8 }
  - { id: epdmq7bejpork1p7fknpw2dtv, from: 41jtk3xh5efyft52ruo1jjc8r, to: 1tmjchsjl8b83yp2ifgtbug7v }
  - { id: d95n99d5w4wgh2bgygamaum2v, from: 2wndqq88vgcy65p25xtwatzx6, to: 1tmjchsjl8b83yp2ifgtbug7v }
  - { id: dx46oh18qx8l7rsrpdokmegeg, from: 7ci13rg3pjl7ev32rauw2nytq, to: 83um54zfff7b1e7ayu7771k6j }
  - { id: 9oswmenv4t7lqvi5lw2gnxdw5, from: bc4fsfx5va1vefasbrcar0xnx, to: 83um54zfff7b1e7ayu7771k6j }
  - { id: as6ixi5430yph6orq4tq9h0v4, from: e8ocgmdw0algcn9p8dy6moia4, to: 7dasac2x5xr5clfuuv0hvk7au }
  - { id: b89a0tloz9pszsd1nv5hwc4if, from: eewa8snb7pe2o9me1cf2zraw8, to: 7dasac2x5xr5clfuuv0hvk7au }
  - { id: e8x7xjhx3vop50hoigsct1nem, from: 2wndqq88vgcy65p25xtwatzx6, to: 7ci13rg3pjl7ev32rauw2nytq }
