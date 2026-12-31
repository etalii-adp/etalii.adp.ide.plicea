# Shared settings of this folder. Committed with the project.
id: 07iybodhgvu3ildr3fcr7llws
name: "Stores"
kind: adp/structure-group@0.0.1
accepts: [adp/source-typescript, adp/structure-group]
children:
  - { id: 9xo9ra1el1rxsmhvmibehaa3n, file: memory-outage-store.ts, name: "memory-outage-store", kind: adp/source-typescript@0.0.1 }
  - { id: b24bk3tectz04xewxxgi22903, file: outage-store.ts, name: "outage-store", kind: adp/source-typescript@0.0.1 }
  - { id: 8sv3r7zw01ogp5gzinahkezqr, file: region-outage-store.ts, name: "region-outage-store", kind: adp/source-typescript@0.0.1 }
canvas:
  - { place: 9xo9ra1el1rxsmhvmibehaa3n, x: 0, y: 0 }
  - { place: b24bk3tectz04xewxxgi22903, x: 255, y: 0 }
  - { place: 8sv3r7zw01ogp5gzinahkezqr, x: 510, y: 0 }
