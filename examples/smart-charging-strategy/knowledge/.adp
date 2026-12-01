# Shared settings of this folder. Committed with the project.
id: 0im5gyddv6wyd9d85j728yhei
name: "Knowledge"
kind: adp/structure-area@0.0.1
icon: database
accepts: [adp/knowledge-designer, adp/knowledge-base, adp/document-markdown, adp/structure-group]
children:
  - { id: 8vdb0e4m7x1wc95d6ic54funu, file: technologies.knowledge.yaml, name: "Technologies", kind: adp/knowledge-designer@0.0.1 }
  - { id: 8cgx17v7s58v12vv0tdqyv5fv, file: stakeholders.knowledge.yaml, name: "Stakeholders", kind: adp/knowledge-designer@0.0.1 }
  - { id: 6ya0hsyna514n8p8mr5y4ljwy, file: milestones.knowledge.yaml, name: "Milestones", kind: adp/knowledge-designer@0.0.1 }
  - { id: cj8pkwig2c0z648oyjl1ljawa, file: risks.knowledge.yaml, name: "Risks", kind: adp/knowledge-designer@0.0.1 }
canvas:
  - { from: 8cgx17v7s58v12vv0tdqyv5fv, to: 8vdb0e4m7x1wc95d6ic54funu }
  - { from: 8vdb0e4m7x1wc95d6ic54funu, to: 6ya0hsyna514n8p8mr5y4ljwy }
  - { from: 6ya0hsyna514n8p8mr5y4ljwy, to: cj8pkwig2c0z648oyjl1ljawa }
