# Shared settings of this folder. Committed with the project.
id: 9qzh3rt1gjq5twle67qy2mqbs
name: "Grid Loss Explorer"
kind: adp/code-net-solution@0.0.1
accepts: [adp/code-net-project, adp/code-net-packages, adp/structure-group]
tools: [adp/code-net-tests-xunit, adp/code-net-analysis-sonar]
children:
  - { id: dnsb3st93u9u6k833keq93e91, file: Directory.Packages.props, name: "Packages", kind: adp/code-net-packages@0.0.1 }
  - { id: cmly5vftadfbrb4zcl0n0ekjv, folder: src }
  - { id: 2omumt3wnlbjcem0r4a4bjxiw, folder: tests }
canvas:
  - { place: cmly5vftadfbrb4zcl0n0ekjv, x: 0, y: 0 }
  - { place: 2omumt3wnlbjcem0r4a4bjxiw, x: 0, y: 190 }
  - { place: dnsb3st93u9u6k833keq93e91, x: 255, y: 0 }
  - { from: 2omumt3wnlbjcem0r4a4bjxiw, to: cmly5vftadfbrb4zcl0n0ekjv }
