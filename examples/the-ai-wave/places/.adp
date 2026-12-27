# Shared settings of this folder. Committed with the project.
id: 41bl8am5v6ny5ahdkeuk2resx
name: "Places"
kind: adp/structure-area@0.0.1
icon: map
accepts: [adp/analysis-map, adp/data-gis-geojson, adp/structure-group]
children:
  - { id: 0245re9aaxa36pfyan0420q6l, file: headquarters.geojson, name: "Headquarters", kind: adp/data-gis-geojson@0.0.1 }
  - { id: 2hq5umkohrodw0dxvnmps6a8j, file: who-sits-where.gmap, name: "Who sits where", kind: adp/analysis-map@0.0.1 }
