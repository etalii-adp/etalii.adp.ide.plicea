# Shared settings of this folder. Committed with the project.
id: cmly5vftadfbrb4zcl0n0ekjv
name: "Source"
kind: adp/structure-group@0.0.1
accepts: [adp/code-dotnet-project, adp/structure-group]
children:
  - { id: 3nemu517jlrcw2exx9e14frhb, folder: Atlas.Grid }
  - { id: ejeostshmh46sb0hah91ma57k, folder: Atlas.Grid.Desktop }
  - { id: 5pc7zefba3xlw2bl9su9z5url, folder: Atlas.Grid.Viewer }
canvas:
  - { place: 3nemu517jlrcw2exx9e14frhb, x: 0, y: 0 }
  - { place: ejeostshmh46sb0hah91ma57k, x: 255, y: 0 }
  - { place: 5pc7zefba3xlw2bl9su9z5url, x: 255, y: 190 }
  - { from: ejeostshmh46sb0hah91ma57k, to: 3nemu517jlrcw2exx9e14frhb }
  - { from: 5pc7zefba3xlw2bl9su9z5url, to: 3nemu517jlrcw2exx9e14frhb }
