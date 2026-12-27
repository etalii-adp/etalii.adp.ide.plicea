# Shared settings of this folder. Committed with the project.
id: 9f0gebn7ltumeh4dmz4wh6q05
name: "The AI wave"
kind: adp/structure-solution@0.0.1
accepts: [adp/structure-area, adp/structure-group, adp/document-markdown]
children:
  - { id: 5njfb2y9ehgo6hphgs04gyqwn, folder: knowledge }
  - { id: dymmuoku8tkj7rlvsj94f0wan, folder: explore }
  - { id: 41bl8am5v6ny5ahdkeuk2resx, folder: places }
  - { id: 5utnhzboncjile5uorif84b18, file: read-me-first.md, name: "Read me first", kind: adp/document-markdown@0.0.1 }
canvas:
  - { place: 5njfb2y9ehgo6hphgs04gyqwn, x: 0, y: 60 }
  - { place: dymmuoku8tkj7rlvsj94f0wan, x: 300, y: 60 }
  - { place: 41bl8am5v6ny5ahdkeuk2resx, x: 0, y: 230 }
  - { place: 5utnhzboncjile5uorif84b18, x: 300, y: 230 }
  - { from: 5njfb2y9ehgo6hphgs04gyqwn, to: dymmuoku8tkj7rlvsj94f0wan }
  - { from: 5njfb2y9ehgo6hphgs04gyqwn, to: 41bl8am5v6ny5ahdkeuk2resx }
  - { note: 07ofle1d3m7bz041s02ibs4hg, by: "Sam Rivera", at: "2026-12-27T09:00:00.000Z", colour: yellow, box: { x: 0, y: -130, width: 560, height: 150 }, text: "**The question**\nEveryone asks whether AI is a bubble.\nIs it? And how would we know?" }
