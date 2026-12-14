# Shared settings of this folder. Committed with the project.
id: 3xrjzb951qy03w5ptgmyl0kps
name: "Map data"
kind: adp/structure-group@0.0.1
accepts: [adp/data-gis-geojson, adp/data-gis-nvg, adp/structure-group]
children:
  - { id: dkc8bpudxx4vwh9h9qbbo91ws, file: regions.geojson, name: "Regions", kind: adp/data-gis-geojson@0.0.1 }
  - { id: d79k5hzbg3mep0wfm0wfib2hm, file: substations.geojson, name: "Substations", kind: adp/data-gis-geojson@0.0.1 }
  - { id: 1q9mexdqsd7bgxj568vi6ahzw, file: feeders.geojson, name: "Feeders", kind: adp/data-gis-geojson@0.0.1 }
  - { id: 69s69dtnwbotu752peq3eifcu, file: transformers.geojson, name: "Transformers", kind: adp/data-gis-geojson@0.0.1 }
  - { id: bk392i6wv1c0yp4c15q6vwsni, file: outages.geojson, name: "Outages", kind: adp/data-gis-geojson@0.0.1 }
  - { id: n7rk2vqh4m0xw9c3tp5ydz8sa, file: outage-response.nvg, name: "Outage response", kind: adp/data-gis-nvg@0.0.1, nvg: 2.0.2 }
