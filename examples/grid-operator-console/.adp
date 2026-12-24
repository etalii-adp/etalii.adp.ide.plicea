# Shared settings of this folder. Committed with the project.
id: 03g21y6y2sp0bluui70be0633
name: "Grid Operator Console"
kind: adp/code-net-solution@0.0.1
accepts: [adp/code-net-project, adp/code-net-packages, adp/structure-group]
tools: [adp/code-net-tests-xunit, adp/code-net-dependencies]
children:
  - { id: 5m4hwgjpeaf8i8sggjh7o266h, file: Directory.Packages.props, name: "Packages", kind: adp/code-net-packages@0.0.1 }
  - { id: e2znkl975e30xcal093fss5p0, folder: src }
  - { id: bmkk7xqh9wo19yoev5kkzxn2g, folder: tests }
canvas:
  - { place: e2znkl975e30xcal093fss5p0, x: 0, y: 0 }
  - { place: bmkk7xqh9wo19yoev5kkzxn2g, x: 0, y: 190 }
  - { place: 5m4hwgjpeaf8i8sggjh7o266h, x: 255, y: 0 }
  - { from: bmkk7xqh9wo19yoev5kkzxn2g, to: e2znkl975e30xcal093fss5p0 }
