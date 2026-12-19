# Shared settings of this folder. Committed with the project.
id: btkyl9io84v0nyglyz9nhn5k0
name: "Chemistry"
kind: adp/structure-area@0.0.1
icon: molecule
accepts: [adp/chemistry-structural-formulas, adp/structure-group]
children:
  - { id: 3s1wsmhr5hvbo6axmmnj4wp87, file: insulating-gases.cml, name: "Insulating gases of switchgear", kind: adp/chemistry-structural-formulas@0.0.1 }
  - { id: 9oohpdancitq1ouix3blnavui, file: battery-electrolyte.cml, name: "Electrolyte of the grid batteries", kind: adp/chemistry-structural-formulas@0.0.1 }
  - { id: 9ezti77zg38cn67kaq9fheo1h, file: carbon-capture.cml, name: "Carbon capture solvents", kind: adp/chemistry-structural-formulas@0.0.1 }
  - { id: b20x808evlelmqnzg102z1vrw, file: energy-carriers.cml, name: "Energy carriers", kind: adp/chemistry-structural-formulas@0.0.1 }
  - { id: 15fiw6tnpraqf28z8xxvxnkf5, file: transformer-oil-additives.cml, name: "Transformer oil additives", kind: adp/chemistry-structural-formulas@0.0.1 }
canvas:
  - { place: 3s1wsmhr5hvbo6axmmnj4wp87, x: 0, y: 0 }
  - { place: 9oohpdancitq1ouix3blnavui, x: 255, y: 0 }
  - { place: 9ezti77zg38cn67kaq9fheo1h, x: 510, y: 0 }
  - { place: b20x808evlelmqnzg102z1vrw, x: 0, y: 190 }
  - { place: 15fiw6tnpraqf28z8xxvxnkf5, x: 255, y: 190 }
  - { from: 9ezti77zg38cn67kaq9fheo1h, to: b20x808evlelmqnzg102z1vrw }
