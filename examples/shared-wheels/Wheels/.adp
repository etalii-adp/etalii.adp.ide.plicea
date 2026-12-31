# Shared settings of this folder. Committed with the project.
id: aypj5xd4uo70zyoca0bz0b8wb
name: "Wheels"
kind: adp/code-dotnet-solution@0.0.1
accepts: [adp/code-dotnet-project, adp/code-dotnet-packages]
tools: [adp/code-dotnet-tests-xunit]
children:
  - { id: c2kigegw1eljm3g3ifkwazm6v, file: Directory.Packages.props, name: "Packages", kind: adp/code-dotnet-packages@0.0.1 }
  - { id: 0r19xma6ukfi1o87ty1zi0y07, folder: Wheels.Shared }
  - { id: 4ns32l1lcoys8hutnuvq2ux5i, folder: Wheels.Backend }
  - { id: dyvhs9r6cdfdyv3wxmzqb30vf, folder: Wheels.Frontend }
  - { id: e0eswufd03psm9iescqshh5q0, folder: Wheels.Backend.Tests }
  - { id: bf9mgj7v9inc6imea885cfu3n, folder: Wheels.Frontend.Tests }
