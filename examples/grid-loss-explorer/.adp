# Shared settings of this folder. Committed with the project.
id: 9qzh3rt1gjq5twle67qy2mqbs
name: "Grid Loss Explorer"
kind: adp/code-dotnet-solution@0.0.1
accepts: [adp/code-dotnet-project, adp/code-dotnet-packages, adp/structure-group]
tools: [adp/code-dotnet-tests-xunit, adp/code-dotnet-analysis-sonar]
children:
  - { id: dnsb3st93u9u6k833keq93e91, file: Directory.Packages.props, name: "Packages", kind: adp/code-dotnet-packages@0.0.1 }
  - { id: cmly5vftadfbrb4zcl0n0ekjv, folder: src }
  - { id: 2omumt3wnlbjcem0r4a4bjxiw, folder: tests }
canvas:
  - { place: cmly5vftadfbrb4zcl0n0ekjv, x: 0, y: 0 }
  - { place: 2omumt3wnlbjcem0r4a4bjxiw, x: 0, y: 190 }
  - { place: dnsb3st93u9u6k833keq93e91, x: 255, y: 0 }
  - { from: 2omumt3wnlbjcem0r4a4bjxiw, to: cmly5vftadfbrb4zcl0n0ekjv }
