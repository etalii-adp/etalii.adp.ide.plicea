id: 0yo1ebg6r59649peqkwi7l4sz
name: "Charging energy"
kind: adp/process-sankey@0.0.1
sankey: 1
format: "{value} MWh"
flow-color: "source"
nodes:
  - { id: 6brxt03w4ly9n586bcjo6hb9a, name: "Grid supply", color: blue }
  - { id: bz4ubyzibkicdxwuv3h57qgd6, name: "Local solar", color: yellow, note: "around noon" }
  - { id: d2gpe2khnsausrxtlovgp15ls, name: "Neighbourhood battery", color: teal, description: "Filled at noon, emptied in the evening peak." }
  - { id: 7u70lpnm6qnb20cl97hbi58rm, name: "Home chargers", color: purple, note: "mostly at night" }
  - { id: 1f0m5kht07jzfpx91awiba800, name: "Workplace chargers", color: purple }
  - { id: 03ap6kjdbmcp8t3duckw86hg1, name: "Public fast chargers", color: pink }
  - { id: esejy9c21vz220xkjg3zp1n8i, name: Cars, color: green }
  - { id: 8o5p69d1cuv0jpwvd2nzujppu, name: Vans, color: green }
  - { id: 99qd473vwj8t458z5gvmlmd3l, name: Buses, color: green }
  - { id: bzyfwnjmn9t2utgcl48p3f45g, name: "Charging losses", color: grey }
flows:
  - { id: 3f84oddui3mlylhkyfu06rutg, from: 6brxt03w4ly9n586bcjo6hb9a, to: 7u70lpnm6qnb20cl97hbi58rm, value: 34 }
  - { id: djj1i4n3x7pkk1rcx0s2ldhnx, from: 6brxt03w4ly9n586bcjo6hb9a, to: 1f0m5kht07jzfpx91awiba800, value: 14 }
  - { id: 2mtmjfu4t1aohaz6edngl2x64, from: 6brxt03w4ly9n586bcjo6hb9a, to: 03ap6kjdbmcp8t3duckw86hg1, value: 14 }
  - { id: 5ifsaxv7wtba4x4053sdtjqp1, from: bz4ubyzibkicdxwuv3h57qgd6, to: 7u70lpnm6qnb20cl97hbi58rm, value: 10 }
  - { id: 27w0vyqqlz8bqiw1kzhlhfn55, from: bz4ubyzibkicdxwuv3h57qgd6, to: 1f0m5kht07jzfpx91awiba800, value: 8 }
  - { id: 1ymlym6zdn6gzibiq699yf2uh, from: d2gpe2khnsausrxtlovgp15ls, to: 7u70lpnm6qnb20cl97hbi58rm, value: 4 }
  - { id: d11zpamg7ox19qtap0mnxewdy, from: d2gpe2khnsausrxtlovgp15ls, to: 03ap6kjdbmcp8t3duckw86hg1, value: 2 }
  - { id: 7wgkgvhfh3a0gk5y6csmoy2ue, from: 7u70lpnm6qnb20cl97hbi58rm, to: esejy9c21vz220xkjg3zp1n8i, value: 45 }
  - { id: 7wo1iswbygczsiv0489f2s9t1, from: 7u70lpnm6qnb20cl97hbi58rm, to: bzyfwnjmn9t2utgcl48p3f45g, value: 3 }
  - { id: 444d4221x9qbc8wkbr3eyikpe, from: 1f0m5kht07jzfpx91awiba800, to: esejy9c21vz220xkjg3zp1n8i, value: 13 }
  - { id: csl9icukv0ebhffs1pyqpvgd5, from: 1f0m5kht07jzfpx91awiba800, to: 8o5p69d1cuv0jpwvd2nzujppu, value: 8 }
  - { id: b7n8j2fxhdtsqqry6su6dbv58, from: 1f0m5kht07jzfpx91awiba800, to: bzyfwnjmn9t2utgcl48p3f45g, value: 1 }
  - { id: 3a392e1gzby4t2b60o1yszij7, from: 03ap6kjdbmcp8t3duckw86hg1, to: 8o5p69d1cuv0jpwvd2nzujppu, value: 8 }
  - { id: dedcvhxe5ubojvdxmngoyhgsz, from: 03ap6kjdbmcp8t3duckw86hg1, to: 99qd473vwj8t458z5gvmlmd3l, value: 7 }
  - { id: baq9ewo4n6nx06hj24zopp2xi, from: 03ap6kjdbmcp8t3duckw86hg1, to: bzyfwnjmn9t2utgcl48p3f45g, value: 1 }
