# Shared settings of this folder. Committed with the project.
id: 48cvw6oa1pwfs6l5op682qfxk
name: "Tariffs"
kind: adp/structure-group@0.0.1
accepts: [adp/source-rust, adp/structure-group]
children:
  - { id: 01l2dyj0dlan6detr91t4xvqy, file: bill.rs, name: "bill", kind: adp/source-rust@0.0.1 }
  - { id: edu3kcna95t9wgh83zllwgb4i, file: day_night.rs, name: "day_night", kind: adp/source-rust@0.0.1 }
  - { id: 2qvnfcrxup0ep11stpblzrroh, file: flat.rs, name: "flat", kind: adp/source-rust@0.0.1 }
  - { id: 2y1zgvtos370frl0c6m9q30gf, file: mod.rs, name: "mod", kind: adp/source-rust@0.0.1 }
canvas:
  - { place: 01l2dyj0dlan6detr91t4xvqy, x: 0, y: 0 }
  - { place: edu3kcna95t9wgh83zllwgb4i, x: 255, y: 0 }
  - { place: 2qvnfcrxup0ep11stpblzrroh, x: 510, y: 0 }
  - { place: 2y1zgvtos370frl0c6m9q30gf, x: 0, y: 190 }
