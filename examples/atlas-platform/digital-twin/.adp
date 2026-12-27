# Shared settings of this folder. Committed with the project.
id: 5jwbxguveblelrocc7gsh28wi
name: "Digital twin"
kind: adp/structure-area@0.0.1
icon: cube
accepts: [adp/scene-usd, adp/scene-usd-binary, adp/scene-story, adp/scene-gltf, adp/scene-glb, adp/construction-bim-ifc, adp/structure-group]
children:
  - { id: 3xt5xu5vynmoy8k118ya4ctth, file: riverside-substation.usda, name: "Riverside substation", kind: adp/scene-usd@0.0.1 }
  - { id: ef88d1qffktu56eyq16h855lq, file: control-building.usdc, name: "Control building", kind: adp/scene-usd-binary@0.0.1 }
  - { id: 8gfs01d0rljoeb84vce0dwszt, file: operations-building.ifc, name: "Operations building", kind: adp/construction-bim-ifc@0.0.1 }
  - { id: 2ji6envw1aoowhrg1fjvhglyg, file: cable-house.ifcxml, name: "Cable house", kind: adp/construction-bim-ifc@0.0.1 }
  - { id: 1ed7zg1kzwnaw511br7rhzwsr, file: morning-round.adp }
  - { id: 3h6zgll5qe4bogtjmlek7s4ms, folder: models }
  - { id: 3lj342whkfihw9vzllrgwfw9l, folder: textures }
canvas:
  - { place: 3xt5xu5vynmoy8k118ya4ctth, x: 0, y: 0 }
  - { place: 3h6zgll5qe4bogtjmlek7s4ms, x: 255, y: 0 }
  - { place: 3lj342whkfihw9vzllrgwfw9l, x: 510, y: 0 }
  - { place: ef88d1qffktu56eyq16h855lq, x: 0, y: 150 }
  - { place: 1ed7zg1kzwnaw511br7rhzwsr, x: 255, y: 150 }
  - { place: 8gfs01d0rljoeb84vce0dwszt, x: 510, y: 150 }
  - { place: 2ji6envw1aoowhrg1fjvhglyg, x: 0, y: 300 }
  - { from: 3h6zgll5qe4bogtjmlek7s4ms, to: 3xt5xu5vynmoy8k118ya4ctth }
  - { from: 3xt5xu5vynmoy8k118ya4ctth, to: 1ed7zg1kzwnaw511br7rhzwsr }
  - { from: 3lj342whkfihw9vzllrgwfw9l, to: 3xt5xu5vynmoy8k118ya4ctth }
