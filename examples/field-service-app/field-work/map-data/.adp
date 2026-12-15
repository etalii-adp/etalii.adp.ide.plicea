# Shared settings of this folder. Committed with the project.
id: kbudzkyn8t4q4j0sjl56x5bv7
name: "Map data"
kind: adp/structure-group@0.0.1
accepts: [adp/data-gis-geojson, adp/data-gis-nvg, adp/structure-group]
children:
  - { id: o47im9giuevmqf6s88kjgy786, file: depots.geojson, name: "Depots", kind: adp/data-gis-geojson@0.0.1 }
  - { id: 7abnoa3qqfz9ksehp9bombvv0, file: todays-visits.geojson, name: "Today's visits", kind: adp/data-gis-geojson@0.0.1 }
  - { id: p78dddldn1r5irfk2ntw7dkxb, file: service-districts.geojson, name: "Service districts", kind: adp/data-gis-geojson@0.0.1 }
  - { id: xlv7a9s8c4d2xgi7oi61mjimd, file: storm-standby.nvg, name: "Storm standby", kind: adp/data-gis-nvg@0.0.1, nvg: 2.0.2 }
