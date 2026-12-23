# Shared settings of this folder. Committed with the project.
id: 217qct2f7de7y2n78g2uqwcwo
name: "Tests"
kind: adp/structure-group@0.0.1
accepts: [adp/source-python, adp/structure-group]
children:
  - { id: 1pbujm00xg1x9fq31se32o8th, file: test_app.py, name: "test_app", kind: adp/source-python@0.0.1 }
  - { id: 175ouag82pd63sf8p1tucrcsa, file: test_charts.py, name: "test_charts", kind: adp/source-python@0.0.1 }
canvas:
  - { place: 1pbujm00xg1x9fq31se32o8th, x: 0, y: 0 }
  - { place: 175ouag82pd63sf8p1tucrcsa, x: 255, y: 0 }
