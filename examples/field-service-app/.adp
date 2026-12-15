# Shared settings of this folder. Committed with the project.
id: m7vhwxly8e4zg5yi2fz6xqu9s
name: "Field Service App"
kind: adp/structure-solution@0.0.1
accepts: [adp/structure-area, adp/structure-group, adp/document-markdown, adp/github-spec-kit]
children:
  - { id: j5t2i8xsrny6bp0r3ddfuaolt, folder: knowledge }
  - { id: 65o9m1gg9ozquxmcms05xb612, folder: explore }
  - { id: htu8p0symv4gewl4y6bi7g4km, folder: technician-app }
  - { id: ojlow4scc2xka1z3xba458lsk, folder: field-work }
  - { id: fitn6x4anwek0vtze2rjpxo89, folder: plan }
  - { id: 2s68igpfe5qsmo84n6yr9ah4y, folder: quality }
  - { id: 7yxxr39fc7tu44h9bfxtb1k7e, folder: components }
  - { id: li4x3cgto9sn5qzfyefbk5rvv, file: read-me-first.md, name: "Read me first", kind: adp/document-markdown@0.0.1 }
  - { id: 7u49mh3g5vjt2q83qxkhbsimd, file: spec-kit.speckit.yaml, name: "Feature specs", kind: adp/github-spec-kit@0.0.1 }
canvas:
  - { place: li4x3cgto9sn5qzfyefbk5rvv, x: 0, y: -170 }
  - { place: 7u49mh3g5vjt2q83qxkhbsimd, x: 580, y: -170 }
  - { place: j5t2i8xsrny6bp0r3ddfuaolt, x: 0, y: 20 }
  - { place: 65o9m1gg9ozquxmcms05xb612, x: 290, y: 20 }
  - { place: fitn6x4anwek0vtze2rjpxo89, x: 580, y: 20 }
  - { place: htu8p0symv4gewl4y6bi7g4km, x: 870, y: 20 }
  - { place: 7yxxr39fc7tu44h9bfxtb1k7e, x: 870, y: 200 }
  - { place: ojlow4scc2xka1z3xba458lsk, x: 580, y: 200 }
  - { place: 2s68igpfe5qsmo84n6yr9ah4y, x: 290, y: 200 }
  - { from: j5t2i8xsrny6bp0r3ddfuaolt, to: 65o9m1gg9ozquxmcms05xb612 }
  - { from: 65o9m1gg9ozquxmcms05xb612, to: fitn6x4anwek0vtze2rjpxo89 }
  - { from: fitn6x4anwek0vtze2rjpxo89, to: htu8p0symv4gewl4y6bi7g4km }
  - { from: 7yxxr39fc7tu44h9bfxtb1k7e, to: htu8p0symv4gewl4y6bi7g4km }
  - { from: htu8p0symv4gewl4y6bi7g4km, to: ojlow4scc2xka1z3xba458lsk }
  - { from: 2s68igpfe5qsmo84n6yr9ah4y, to: htu8p0symv4gewl4y6bi7g4km }
  - { note: ftt3cxtf9iywc60zesfb2f2fx, by: "Jonas Weber", at: "2026-12-02T08:30:00.000Z", colour: yellow, box: { x: 290, y: -180, width: 260, height: 150 }, text: "**Before the pilot with the North crews**\n- [x] Planning day works offline\n- [ ] Photos of the meter before and after\n- [ ] Visits for silent meters\n  - *waits on Atlas spec 004*" }
