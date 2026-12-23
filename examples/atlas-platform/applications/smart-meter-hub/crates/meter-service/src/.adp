# Shared settings of this folder. Committed with the project.
id: 05bg5ui081jwqhn2gjtkeexqq
name: "Source"
kind: adp/structure-group@0.0.1
accepts: [adp/source-rust, adp/structure-group]
children:
  - { id: co0mrvajulmoff5l7r9q7g00d, file: lib.rs, name: "lib", kind: adp/source-rust@0.0.1 }
  - { id: cion0xykl4ic4lkh26mdp4mqn, file: main.rs, name: "main", kind: adp/source-rust@0.0.1 }
canvas:
  - { place: co0mrvajulmoff5l7r9q7g00d, x: 0, y: 0 }
  - { place: cion0xykl4ic4lkh26mdp4mqn, x: 255, y: 0 }
