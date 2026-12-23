# Shared settings of this folder. Committed with the project.
id: 9boz7jfymikdfmdmsgz1b4k61
name: "Simulated head-end system"
kind: adp/structure-group@0.0.1
accepts: [adp/source-python, adp/structure-group]
children:
  - { id: advk0is48trw8qubsa5nn0zwk, file: meters.py, name: "Simulated meters", kind: adp/source-python@0.0.1 }
  - { id: 8qvu57xqrwlugaompsq4pajzf, file: server.py, name: "Simulated head-end server", kind: adp/source-python@0.0.1 }
  - { id: 97k9kiyg5u04ppeztpsxh8eaf, file: __init__.py, name: "Package", kind: adp/source-python@0.0.1 }
canvas:
  - { place: advk0is48trw8qubsa5nn0zwk, x: 0, y: 0 }
  - { place: 8qvu57xqrwlugaompsq4pajzf, x: 255, y: 0 }
  - { place: 97k9kiyg5u04ppeztpsxh8eaf, x: 510, y: 0 }
  - { from: 8qvu57xqrwlugaompsq4pajzf, to: advk0is48trw8qubsa5nn0zwk }
