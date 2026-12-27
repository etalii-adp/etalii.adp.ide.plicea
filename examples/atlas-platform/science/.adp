# Shared settings of this folder. Committed with the project.
id: aszro0d1ceyrdu887b27er6u5
name: "Science"
kind: adp/structure-area@0.0.1
icon: sigma
accepts: [adp/science-math-mathml, adp/science-math-openmath, adp/science-computation-jupyter-notebook, adp/structure-group]
children:
  - { id: 8mjsyw63t18o6k5eepbmkqj79, file: kinematics.mml, name: "Kinematics of the service vans", kind: adp/science-math-mathml@0.0.1 }
  - { id: s6euqfvws01txfaas6y4ghdbi, file: quadratic-formula.mml, name: "Quadratic formula", kind: adp/science-math-mathml@0.0.1 }
  - { id: suumogje2yfaz46z7rzcdj7r0, file: linear-algebra.mml, name: "Load flow as linear algebra", kind: adp/science-math-mathml@0.0.1 }
  - { id: 2y7thi24kau9zvh34cn4ebb24, file: feeder-losses.omt, name: "Losses on a feeder", kind: adp/science-math-openmath@0.0.1 }
  - { id: 2lthulnp673woxpvo4v5fatwo, file: charging-load-analysis.ipynb, name: "Charging load on the depot feeder", kind: adp/science-computation-jupyter-notebook@0.0.1 }
  - { id: puh68caba0ip2gas188asdy15, folder: from-elsewhere }
canvas:
  - { place: 8mjsyw63t18o6k5eepbmkqj79, x: 0, y: 0 }
  - { place: s6euqfvws01txfaas6y4ghdbi, x: 255, y: 0 }
  - { place: suumogje2yfaz46z7rzcdj7r0, x: 510, y: 0 }
  - { place: 2y7thi24kau9zvh34cn4ebb24, x: 255, y: 190 }
  - { place: puh68caba0ip2gas188asdy15, x: 0, y: 190 }
  - { place: 2lthulnp673woxpvo4v5fatwo, x: 510, y: 190 }
