# Shared settings of this folder. Committed with the project.
id: 03g21y6y2sp0bluui70be0633
name: "Grid Operator Console"
kind: adp/code-dotnet-solution@0.0.1
accepts: [adp/code-dotnet-project, adp/code-dotnet-packages, adp/structure-group]
tools: [adp/code-dotnet-tests-xunit, adp/code-dotnet-dependencies]
children:
  - { id: 5m4hwgjpeaf8i8sggjh7o266h, file: Directory.Packages.props, name: "Packages", kind: adp/code-dotnet-packages@0.0.1 }
  - { id: e2znkl975e30xcal093fss5p0, folder: src }
  - { id: bmkk7xqh9wo19yoev5kkzxn2g, folder: tests }
canvas:
  - { place: e2znkl975e30xcal093fss5p0, x: 0, y: 0 }
  - { place: bmkk7xqh9wo19yoev5kkzxn2g, x: 0, y: 190 }
  - { place: 5m4hwgjpeaf8i8sggjh7o266h, x: 255, y: 0 }
  - { from: bmkk7xqh9wo19yoev5kkzxn2g, to: e2znkl975e30xcal093fss5p0 }
