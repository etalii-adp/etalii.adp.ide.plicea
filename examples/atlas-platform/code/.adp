# Shared settings of this folder. Committed with the project.
id: dnklxrmiaghek8jblv3wl5teb
name: ".NET code"
kind: adp/structure-area@0.0.1
icon: code
accepts: [adp/code-net-solution, adp/code-net-project, adp/structure-group]
children:
  - { id: 9qzh3rt1gjq5twle67qy2mqbs, file: Atlas.Grid.slnx, name: "Atlas.Grid", kind: adp/code-net-solution@0.0.1, tools: [adp/code-net-tests-xunit] }
  - { id: cmly5vftadfbrb4zcl0n0ekjv, folder: src }
  - { id: 2omumt3wnlbjcem0r4a4bjxiw, folder: tests }
canvas:
  - { place: 9qzh3rt1gjq5twle67qy2mqbs, x: 0, y: 0 }
  - { place: cmly5vftadfbrb4zcl0n0ekjv, x: 255, y: 0 }
  - { place: 2omumt3wnlbjcem0r4a4bjxiw, x: 255, y: 190 }
  - { from: 2omumt3wnlbjcem0r4a4bjxiw, to: cmly5vftadfbrb4zcl0n0ekjv }
