# Shared settings of this folder. Committed with the project.
id: dsfe4wrpr5vxb8582298ha15z
name: "Packages"
kind: adp/structure-group@0.0.1
accepts: [adp/structure-group]
children:
  - { id: 6zevabecd7bkr0yajrmxlkrqb, folder: outage-library }
  - { id: chogd4ctlo1rw4h9bb6g8dae3, folder: outage-service }
  - { id: dq9zu781iioqlojr6xmt2ipr3, folder: outage-web }
  - { id: 25slhvr1f2vgixaezra1m7kst, folder: outage-tests }
canvas:
  - { place: 6zevabecd7bkr0yajrmxlkrqb, x: 0, y: 0 }
  - { place: chogd4ctlo1rw4h9bb6g8dae3, x: 255, y: 0 }
  - { place: dq9zu781iioqlojr6xmt2ipr3, x: 510, y: 0 }
  - { place: 25slhvr1f2vgixaezra1m7kst, x: 0, y: 190 }
  - { from: chogd4ctlo1rw4h9bb6g8dae3, to: 6zevabecd7bkr0yajrmxlkrqb }
  - { from: dq9zu781iioqlojr6xmt2ipr3, to: chogd4ctlo1rw4h9bb6g8dae3 }
  - { from: 25slhvr1f2vgixaezra1m7kst, to: 6zevabecd7bkr0yajrmxlkrqb }
  - { from: 25slhvr1f2vgixaezra1m7kst, to: chogd4ctlo1rw4h9bb6g8dae3 }
