# Shared settings of this folder. Committed with the project.
id: 0bi8o9am0axw43r5kmxiutm9x
name: "Ingestion"
kind: adp/structure-area@0.0.1
icon: inbox
accepts: [adp/structure-group, adp/data-pipeline, adp/data-source, adp/knowledge-scribbles]
children:
  - { id: 2y00e8a9m54d4v1t4f11t8cgv, folder: sources }
  - { id: 0iblxuegyh64humvcb8h9ras4, folder: pipelines }
  - { id: 3h8k1v6p0d4n9s2x7c5b0m4q1, file: smart-meter-data-flow.adp }
canvas:
  - { from: 2y00e8a9m54d4v1t4f11t8cgv, to: 0iblxuegyh64humvcb8h9ras4 }
  - { note: c2r78l01va9t376ne3rncil2b, by: "Jonas Weber", at: "2026-11-28T11:20:00.000Z", colour: blue, box: { x: 0, y: 230, width: 300, height: 120 }, text: "The <u>weather feed</u> is asked every hour.\nEverything else arrives as it happens." }
