# Shared settings of this folder. Committed with the project.
id: ejeostshmh46sb0hah91ma57k
name: "Feeder calculator"
kind: adp/structure-group@0.0.1
accepts: [adp/code-net-project, adp/source-csharp, adp/structure-group]
children:
  - { id: 64a7uwy9jsh4u7ugi9pccjekh, file: Atlas.Grid.Desktop.csproj, name: "Atlas.Grid.Desktop", kind: adp/code-net-project@0.0.1 }
  - { id: 32od6mah6rxbvubdcdvihvlc8, file: Program.cs, name: "Program", kind: adp/source-csharp@0.0.1 }
  - { id: em6qrdlek4mzm5bs2vhotc24k, file: FeederForm.cs, name: "FeederForm", kind: adp/source-csharp@0.0.1 }
  - { id: 8xars4cbgavlxt8xuu4nbz8uv, file: SampleFeeders.cs, name: "SampleFeeders", kind: adp/source-csharp@0.0.1 }
canvas:
  - { place: 64a7uwy9jsh4u7ugi9pccjekh, x: 0, y: 0 }
  - { place: 32od6mah6rxbvubdcdvihvlc8, x: 255, y: 0 }
  - { place: em6qrdlek4mzm5bs2vhotc24k, x: 510, y: 0 }
  - { place: 8xars4cbgavlxt8xuu4nbz8uv, x: 0, y: 190 }
