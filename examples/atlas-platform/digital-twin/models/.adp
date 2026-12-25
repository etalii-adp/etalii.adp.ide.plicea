# Shared settings of this folder. Committed with the project.
id: 3h6zgll5qe4bogtjmlek7s4ms
name: "Equipment models"
kind: adp/structure-group@0.0.1
accepts: [adp/scene-gltf, adp/scene-glb, adp/scene-usd-binary, adp/structure-group]
children:
  - { id: 19ceflua3ddf50qk0iojmp57s, file: transformer.glb, name: "Power transformer", kind: adp/scene-glb@0.0.1 }
  - { id: 8s0odag454q124em3z7fjmzfc, file: circuit-breaker.glb, name: "Circuit breaker", kind: adp/scene-glb@0.0.1 }
  - { id: 9zcuruo31rzze9d4r4592lu8p, file: cooling-fan.gltf, name: "Cooling fan", kind: adp/scene-gltf@0.0.1 }
  - { id: 58irxel2jy57201fv2s3o7ii8, file: switchgear-cabinet.usdz, name: "Switchgear cabinet", kind: adp/scene-usd-binary@0.0.1 }
canvas:
  - { place: 19ceflua3ddf50qk0iojmp57s, x: 0, y: 0 }
  - { place: 8s0odag454q124em3z7fjmzfc, x: 255, y: 0 }
  - { place: 9zcuruo31rzze9d4r4592lu8p, x: 510, y: 0 }
  - { place: 58irxel2jy57201fv2s3o7ii8, x: 765, y: 0 }
