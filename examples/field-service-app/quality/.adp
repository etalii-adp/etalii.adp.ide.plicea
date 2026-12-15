# Shared settings of this folder. Committed with the project.
id: 2s68igpfe5qsmo84n6yr9ah4y
name: "Quality"
kind: adp/structure-area@0.0.1
icon: shield
accepts: [adp/structure-group, adp/knowledge-cascading-dependency-graph, adp/quality-procedure]
children:
  - { id: h6r8j5fg162olifsw4zede0yd, file: when-a-part-stops.adp }
  - { id: jpoza870l03vnzk9qkh0o90g4, folder: test-suites }
  - { id: 76gp1jocoiemesbfbm31xbve3, file: acceptance-in-the-field.procedure.ded, name: "Acceptance in the field", kind: adp/quality-procedure@0.0.1 }
canvas:
  - { from: jpoza870l03vnzk9qkh0o90g4, to: 76gp1jocoiemesbfbm31xbve3 }
