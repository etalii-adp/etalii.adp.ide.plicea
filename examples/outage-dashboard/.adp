# Shared settings of this folder. Committed with the project.
id: d20wftd2bwk4akiko70vgme8y
name: "Outage Dashboard"
kind: adp/structure-group@0.0.1
icon: code
accepts: [adp/code-nodejs-solution, adp/code-nodejs-project, adp/structure-group]
tools: [adp/code-nodejs-dependencies]
children:
  - { id: 8kb5k8nvqqhf81i1njm7r0cic, file: package.json, name: "atlas-outages", kind: adp/code-nodejs-solution@0.0.1, tools: [adp/code-nodejs-tests] }
  - { id: dsfe4wrpr5vxb8582298ha15z, folder: packages }
canvas:
  - { place: 8kb5k8nvqqhf81i1njm7r0cic, x: 0, y: 0 }
  - { place: dsfe4wrpr5vxb8582298ha15z, x: 255, y: 0 }
  - { from: 8kb5k8nvqqhf81i1njm7r0cic, to: dsfe4wrpr5vxb8582298ha15z }
