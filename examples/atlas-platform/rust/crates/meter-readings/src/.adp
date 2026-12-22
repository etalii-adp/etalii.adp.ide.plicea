# Shared settings of this folder. Committed with the project.
id: 9fd6xz448nc372q6afptm0uxd
name: "Source"
kind: adp/structure-group@0.0.1
accepts: [adp/source-rust, adp/structure-group]
children:
  - { id: 8yt5jdu8uxgaw9xuwnmt8uheq, file: lib.rs, name: "lib", kind: adp/source-rust@0.0.1 }
  - { id: 44faog1cueq1yg0gxd9qsapve, file: reading.rs, name: "reading", kind: adp/source-rust@0.0.1 }
  - { id: bngrca7czgc13ysgfkxasouhl, file: usage.rs, name: "usage", kind: adp/source-rust@0.0.1 }
canvas:
  - { place: 8yt5jdu8uxgaw9xuwnmt8uheq, x: 0, y: 0 }
  - { place: 44faog1cueq1yg0gxd9qsapve, x: 255, y: 0 }
  - { place: bngrca7czgc13ysgfkxasouhl, x: 510, y: 0 }
