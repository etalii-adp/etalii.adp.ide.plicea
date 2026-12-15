# Shared settings of this folder. Committed with the project.
id: j5t2i8xsrny6bp0r3ddfuaolt
name: "Knowledge"
kind: adp/structure-area@0.0.1
icon: database
accepts: [adp/knowledge-designer, adp/knowledge-base, adp/document-markdown, adp/structure-group]
children:
  - { id: 9dctclyv5dh2ehsimj2nh393n, file: technicians.adp }
  - { id: y1k38w6ql22x1et8to2hahpmf, file: visit-kinds.adp }
  - { id: onme8rvew23ifu7wir5swtjf3, file: field-risks.adp }
canvas:
  - { from: 9dctclyv5dh2ehsimj2nh393n, to: y1k38w6ql22x1et8to2hahpmf }
  - { from: y1k38w6ql22x1et8to2hahpmf, to: onme8rvew23ifu7wir5swtjf3 }
