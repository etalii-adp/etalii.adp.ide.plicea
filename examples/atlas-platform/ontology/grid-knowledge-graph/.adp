# Shared settings of this folder. Committed with the project.
id: 95dnnc07g9nbg9gw5ekbrn7l9
name: "Grid knowledge graph"
kind: adp/data-knowledge-graph@0.0.1
accepts: [adp/data-graph-view, adp/data-graph-query]
children:
  - { id: cwl2n7nhjibxirf1bd3wgt9or, file: network-of-lage-weide.gview, name: "Network of Lage Weide", kind: adp/data-graph-view@0.0.1 }
  - { id: 8z4elu76v1z9akohzinmqqp59, file: regions-and-feeders.gview, name: "Regions and feeders", kind: adp/data-graph-view@0.0.1 }
  - { id: cgnbkrfcn6rclayet8arscyjn, file: customers-and-their-meters.gview, name: "Customers and their meters", kind: adp/data-graph-view@0.0.1 }
  - { id: c1ax946bf4x6o5z4zvpaw1zj2, file: behind-the-open-switch.gview, name: "Behind the open switch", kind: adp/data-graph-view@0.0.1 }
  - { id: 17fcyyawkafg86ldstiq5qi1p, file: large-transformers.gql, name: "Large transformers", kind: adp/data-graph-query@0.0.1 }
  - { id: 5725gwpittf91x3qofx3ul7h0, file: service-points-per-substation.gql, name: "Service points per substation", kind: adp/data-graph-query@0.0.1 }
  - { id: 45ex9bvy2d1tmjmsoob6nkjw2, file: customers-behind-an-open-switch.gql, name: "Customers behind an open switch", kind: adp/data-graph-query@0.0.1 }
  - { id: 2n4rsi3ltt0mj280biotzuoe8, file: business-contracts.gql, name: "Business contracts", kind: adp/data-graph-query@0.0.1 }
