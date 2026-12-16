id: g7prqse2t3zzhqouwqx7jk9rk
name: "Outage impact"
kind: adp/knowledge-cascading-dependency-graph@0.0.1
elements:
  - { id: b8lcy9lfwui5i56dyjtw3ntdn, name: "Cloud region", x: 0, y: 0, knockout: 25 }
  - { id: 5x9zd6c0htntt0qn5hb6fp6ez, name: "Identity and access", x: 0, y: 160, knockout: 25 }
  - { id: 57wljpth9rtbba8suuqx3pfz0, name: "Customer sync", x: 0, y: 320, knockout: 25 }
  - { id: exrzp5k26ssteq6cw8bpzsaq3, name: "Telemetry stream", x: 0, y: 480, knockout: 25, critical: true }
  - { id: 1150ylwj432yddcm6vxar6s5b, name: "Weather enrichment", x: 0, y: 640, knockout: 25 }
  - { id: a9fv67oo49t4ku9gq9elp1kyh, name: "Grid topology", x: 240, y: 0, knockout: 25 }
  - { id: 8o1u7cwfdtr2o5j6ds4naas7p, name: "Meter readings to Bronze", x: 240, y: 480, knockout: 50 }
  - { id: 92pdq4p3k2hoad87cdgwsh4wb, name: "Grid knowledge graph", x: 480, y: 0, knockout: 25, warning: 50 }
  - { id: 7hs6rsyr1pzcdo7qemurvsibh, name: "Report an outage", x: 480, y: 160, knockout: 25 }
  - { id: 7p8g0i49tgcsvb08vz7z58o70, name: "My usage", x: 480, y: 320, knockout: 25, warning: 70 }
  - { id: b3wp4re9jhuprd6a97l0turkl, name: "Anomaly detection", x: 480, y: 480, knockout: 25 }
  - { id: alu89uaijmmn0izkd03n1wmp8, name: "Load forecast", x: 480, y: 640, knockout: 25, warning: 60 }
  - { id: 9wmlcuf7nh21mtsuyhtoryjsx, name: "Live outage map", x: 720, y: 160, knockout: 25, warning: 70 }
  - { id: a9nt8fd7gzvop0jga6vggq8np, name: "Outage triage agent", x: 720, y: 320, knockout: 25, warning: 70 }
  - { id: 9zta23dzxvfrq9gu6yhjy70hj, name: "Load forecast overview", x: 720, y: 640, knockout: 25 }
  - { id: 9ekdemwapd0ab5cxqlaa6qfhh, name: "Admin console", x: 240, y: 160, knockout: 25 }
dependencies:
  - { id: 7ap4ak5wrhqa2zr2lh1kjpyin, from: b8lcy9lfwui5i56dyjtw3ntdn, to: 8o1u7cwfdtr2o5j6ds4naas7p }
  - { id: 1w44rcoodz2a2f42oxikmohcq, from: exrzp5k26ssteq6cw8bpzsaq3, to: 8o1u7cwfdtr2o5j6ds4naas7p }
  - { id: 3tah6y2v0cs476rekpytrgu5m, from: a9fv67oo49t4ku9gq9elp1kyh, to: 92pdq4p3k2hoad87cdgwsh4wb }
  - { id: coo0qeag8vmue86cf37v9jamp, from: 8o1u7cwfdtr2o5j6ds4naas7p, to: 92pdq4p3k2hoad87cdgwsh4wb }
  - { id: 5yfriw8cc127raut2q1bmoyye, from: 5x9zd6c0htntt0qn5hb6fp6ez, to: 7hs6rsyr1pzcdo7qemurvsibh }
  - { id: ccvb9lcwp7pew4qcwkgkwf77h, from: 57wljpth9rtbba8suuqx3pfz0, to: 7hs6rsyr1pzcdo7qemurvsibh }
  - { id: 1eza0gf4qzybe8gz8py4p8a1e, from: 8o1u7cwfdtr2o5j6ds4naas7p, to: 7p8g0i49tgcsvb08vz7z58o70 }
  - { id: 3ewim9shwpws0ykb75mcylsx6, from: 5x9zd6c0htntt0qn5hb6fp6ez, to: 7p8g0i49tgcsvb08vz7z58o70 }
  - { id: bmu9dkp2naq2opq2jklg6p0mo, from: 57wljpth9rtbba8suuqx3pfz0, to: 7p8g0i49tgcsvb08vz7z58o70 }
  - { id: 7cot4z1s38319ydvcsyt00t55, from: 8o1u7cwfdtr2o5j6ds4naas7p, to: b3wp4re9jhuprd6a97l0turkl }
  - { id: bijbft4qv3vkf2aivw7cmwbmf, from: 8o1u7cwfdtr2o5j6ds4naas7p, to: alu89uaijmmn0izkd03n1wmp8 }
  - { id: drp0auoid7cgw9obakx8ivijg, from: 1150ylwj432yddcm6vxar6s5b, to: alu89uaijmmn0izkd03n1wmp8 }
  - { id: d6cm5087bnmckjaeihvffhdj1, from: 92pdq4p3k2hoad87cdgwsh4wb, to: 9wmlcuf7nh21mtsuyhtoryjsx }
  - { id: dz8jo0izsi4q6ainehk73bj2v, from: a9nt8fd7gzvop0jga6vggq8np, to: 9wmlcuf7nh21mtsuyhtoryjsx }
  - { id: 521ysxrak22mafh68t4ewg16j, from: 7hs6rsyr1pzcdo7qemurvsibh, to: 9wmlcuf7nh21mtsuyhtoryjsx }
  - { id: 5492obdalqt0iy87sb7a4ccz5, from: b3wp4re9jhuprd6a97l0turkl, to: a9nt8fd7gzvop0jga6vggq8np }
  - { id: 4zb3i1ujx7adxvu23u1bnddzj, from: 92pdq4p3k2hoad87cdgwsh4wb, to: a9nt8fd7gzvop0jga6vggq8np }
  - { id: dyainenc5non584mvdjg5z902, from: 9wmlcuf7nh21mtsuyhtoryjsx, to: a9nt8fd7gzvop0jga6vggq8np }
  - { id: extnxqktlc8lzi980n51rok1h, from: alu89uaijmmn0izkd03n1wmp8, to: 9zta23dzxvfrq9gu6yhjy70hj }
  - { id: 0yh1sivnfa8nlv27tpljjrua5, from: 5x9zd6c0htntt0qn5hb6fp6ez, to: 9ekdemwapd0ab5cxqlaa6qfhh }
  - { id: 3c9pf6an4gdvwd2u5qkukrnx8, from: b8lcy9lfwui5i56dyjtw3ntdn, to: 92pdq4p3k2hoad87cdgwsh4wb }
