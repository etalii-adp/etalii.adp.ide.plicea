# Shared settings of this folder. Committed with the project.
id: 3hrboxpt181yl7wr39nh9hhbv
name: "Ontology"
kind: adp/structure-area@0.0.1
icon: graph
accepts: [adp/data-ontology, adp/data-knowledge-graph, adp/structure-group]
children:
  - { id: 034sidy1chuwiynomxpe6uh8o, folder: asset-model }
  - { id: 3r1uqv6daflva816uf0vl3cte, folder: customer-model }
  - { id: 08moklr1aja7mhonh23n7s0z4, folder: grid-topology }
  - { id: 95dnnc07g9nbg9gw5ekbrn7l9, folder: grid-knowledge-graph }
  - { id: 7mjb954p60z2s56g7iibruzsp, folder: vocabularies }
canvas:
  - { from: 034sidy1chuwiynomxpe6uh8o, to: 95dnnc07g9nbg9gw5ekbrn7l9 }
  - { from: 3r1uqv6daflva816uf0vl3cte, to: 95dnnc07g9nbg9gw5ekbrn7l9 }
  - { from: 08moklr1aja7mhonh23n7s0z4, to: 95dnnc07g9nbg9gw5ekbrn7l9 }
