# Shared settings of this folder. Committed with the project.
id: dvgn4ecb3nkden8nsl0pdn8ra
name: "Grid tests"
kind: adp/structure-group@0.0.1
accepts: [adp/code-net-project, adp/source-csharp, adp/structure-group]
children:
  - { id: 3g1itnsumslifaj425whpvz77, file: Atlas.Grid.Tests.csproj, name: "Atlas.Grid.Tests", kind: adp/code-net-project@0.0.1, tools: [adp/code-net-tests-xunit] }
  - { id: 48thsr9izqs44uvo5izzdwrtw, file: FeederTests.cs, name: "FeederTests", kind: adp/source-csharp@0.0.1 }
  - { id: ecub3jwoa7rbo0urujq2qp6uq, file: LineLossesTests.cs, name: "LineLossesTests", kind: adp/source-csharp@0.0.1 }
canvas:
  - { place: 3g1itnsumslifaj425whpvz77, x: 0, y: 0 }
  - { place: 48thsr9izqs44uvo5izzdwrtw, x: 255, y: 0 }
  - { place: ecub3jwoa7rbo0urujq2qp6uq, x: 510, y: 0 }
