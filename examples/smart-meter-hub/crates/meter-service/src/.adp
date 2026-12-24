# Shared settings of this folder. Committed with the project.
id: 05bg5ui081jwqhn2gjtkeexqq
name: "Source"
kind: adp/structure-group@0.0.1
accepts: [adp/source-rust, adp/structure-group]
children:
  - { id: co0mrvajulmoff5l7r9q7g00d, file: lib.rs, name: "lib", kind: adp/source-rust@0.0.1 }
  - { id: cion0xykl4ic4lkh26mdp4mqn, file: main.rs, name: "main", kind: adp/source-rust@0.0.1 }
  - { id: dv0psw4spkdyf0bw9k325ju65, file: source.rs, name: "source", kind: adp/source-rust@0.0.1 }
  - { id: 6395366hu7hfns1o2nx3pcc2j, file: watch.rs, name: "watch", kind: adp/source-rust@0.0.1 }
canvas:
  - { place: co0mrvajulmoff5l7r9q7g00d, x: 0, y: 0 }
  - { place: cion0xykl4ic4lkh26mdp4mqn, x: 255, y: 0 }
  - { place: dv0psw4spkdyf0bw9k325ju65, x: 510, y: 0 }
  - { place: 6395366hu7hfns1o2nx3pcc2j, x: 0, y: 190 }
