# Shared settings of this folder. Committed with the project.
id: bmkk7xqh9wo19yoev5kkzxn2g
name: "Tests"
kind: adp/structure-group@0.0.1
accepts: [adp/code-dotnet-project, adp/structure-group]
tools: [adp/code-dotnet-tests-xunit]
children:
  - { id: a5cmb1c0u1rcviysuobjhbyy3, folder: Atlas.ConsoleClient.Tests }
canvas:
  - { place: a5cmb1c0u1rcviysuobjhbyy3, x: 0, y: 0 }
