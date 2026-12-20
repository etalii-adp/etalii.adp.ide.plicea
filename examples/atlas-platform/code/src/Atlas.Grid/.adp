# Shared settings of this folder. Committed with the project.
id: 3nemu517jlrcw2exx9e14frhb
name: "Grid library"
kind: adp/structure-group@0.0.1
accepts: [adp/code-net-project, adp/source-csharp, adp/structure-group]
children:
  - { id: eh3bf7tzgv7cx49c2yw99dhd1, file: Atlas.Grid.csproj, name: "Atlas.Grid", kind: adp/code-net-project@0.0.1 }
  - { id: a600owtgz5r36jeqfocb9tjns, file: Feeder.cs, name: "Feeder", kind: adp/source-csharp@0.0.1 }
  - { id: dtzhzdxyz0z73pcpov190qh4t, file: Segment.cs, name: "Segment", kind: adp/source-csharp@0.0.1 }
  - { id: 39nnu7e4lfkjkyjet41kj9mtw, file: LineLosses.cs, name: "LineLosses", kind: adp/source-csharp@0.0.1 }
canvas:
  - { place: eh3bf7tzgv7cx49c2yw99dhd1, x: 0, y: 0 }
  - { place: a600owtgz5r36jeqfocb9tjns, x: 255, y: 0 }
  - { place: dtzhzdxyz0z73pcpov190qh4t, x: 510, y: 0 }
  - { place: 39nnu7e4lfkjkyjet41kj9mtw, x: 0, y: 190 }
