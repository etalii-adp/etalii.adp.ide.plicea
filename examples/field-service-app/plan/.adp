# Shared settings of this folder. Committed with the project.
id: fitn6x4anwek0vtze2rjpxo89
name: "Plan"
kind: adp/structure-area@0.0.1
icon: calendar
accepts: [adp/requirements-hierarchical-designer, adp/knowledge-timeline, adp/knowledge-dependency-graph, adp/knowledge-base, adp/knowledge-designer, adp/ai-prompt-queue, adp/document-markdown, adp/structure-group]
children:
  - { id: myj7nn4gie2sox4ujckmmi7pl, file: field-app-requirements.requirements.md, name: "Requirements of the app", kind: adp/requirements-hierarchical-designer@0.0.1 }
  - { id: 2n0nwje9y5ob4on3zsrskbsxh, file: release-roadmap.tml, name: "Release roadmap", kind: adp/knowledge-timeline@0.0.1 }
  - { id: 4kwl9l9b6i531hipb80q90kgy, file: release-dependencies.dgr, name: "What the releases depend on", kind: adp/knowledge-dependency-graph@0.0.1 }
  - { id: 8rqsm9adv8eql2koidzgtuwe3, file: decision-log.kb.yaml, name: "Decision log", kind: adp/knowledge-base@0.0.1 }
  - { id: dc4younf1msq65doasvy6b1z6, file: next-for-the-agent.prompts.md, name: "Next for the agent", kind: adp/ai-prompt-queue@0.0.1 }
canvas:
  - { from: myj7nn4gie2sox4ujckmmi7pl, to: 4kwl9l9b6i531hipb80q90kgy }
  - { from: 4kwl9l9b6i531hipb80q90kgy, to: 2n0nwje9y5ob4on3zsrskbsxh }
  - { from: 8rqsm9adv8eql2koidzgtuwe3, to: myj7nn4gie2sox4ujckmmi7pl }
  - { from: myj7nn4gie2sox4ujckmmi7pl, to: dc4younf1msq65doasvy6b1z6 }
