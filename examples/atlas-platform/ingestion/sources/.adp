# Shared settings of this folder. Committed with the project.
id: 2y00e8a9m54d4v1t4f11t8cgv
name: "Sources"
kind: adp/structure-group@0.0.1
view: files
accepts: [adp/data-source, adp/structure-group]
children:
  - { id: 66wvfehlkou3negd9mpbx3obm, file: smart-meter-readings.source.yaml, name: "Smart meter readings", kind: adp/data-source@0.0.1 }
  - { id: 0e7lmoe2nukk7dtckibfpmg3h, file: scada-telemetry.source.yaml, name: "SCADA telemetry", kind: adp/data-source@0.0.1 }
  - { id: 6ea98xfun0z0jisledlvn0y32, file: weather-feed.source.yaml, name: "Weather feed", kind: adp/data-source@0.0.1 }
  - { id: 06pfyydkfvu1nvu2pn3jhh5ja, file: crm-export.source.yaml, name: "CRM export", kind: adp/data-source@0.0.1 }
