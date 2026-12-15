# Shared settings of this folder. Committed with the project.
id: 65o9m1gg9ozquxmcms05xb612
name: "Explore"
kind: adp/structure-area@0.0.1
icon: compass
accepts: [adp/knowledge-mind-map, adp/knowledge-technology-radar, adp/knowledge-hype-cycle-graph, adp/knowledge-causal-loop, adp/knowledge-wardley-map, adp/knowledge-base, adp/knowledge-designer, adp/knowledge-scribbles, adp/document-markdown, adp/structure-group]
children:
  - { id: 4ku6ccqgm42sq739vgoyqde9o, file: app-ideas.mm, name: "What the app could do", kind: adp/knowledge-mind-map@0.0.1 }
  - { id: pvz62al43m1zt8po04zkm2xtf, file: second-visits.cld, name: "Why a visit is made twice", kind: adp/knowledge-causal-loop@0.0.1 }
  - { id: o2hha3xqlpbgje0pukronkd32, file: technician-day.adp }
  - { id: 8mhqf0u9rq47b58qysyb133x7, file: mobile-technology-radar.radar.yaml, name: "Mobile technologies", kind: adp/knowledge-technology-radar@0.0.1 }
  - { id: z7yj1yflkakyhgjo65dfqnrz3, file: planner-to-meter.owm, name: "From the planner to the meter", kind: adp/knowledge-wardley-map@0.0.1 }
canvas:
  - { place: o2hha3xqlpbgje0pukronkd32, x: 0, y: 0 }
  - { place: 4ku6ccqgm42sq739vgoyqde9o, x: 300, y: 0 }
  - { place: pvz62al43m1zt8po04zkm2xtf, x: 300, y: 170 }
  - { place: 8mhqf0u9rq47b58qysyb133x7, x: 600, y: 0 }
  - { place: z7yj1yflkakyhgjo65dfqnrz3, x: 600, y: 170 }
  - { from: o2hha3xqlpbgje0pukronkd32, to: 4ku6ccqgm42sq739vgoyqde9o }
  - { from: pvz62al43m1zt8po04zkm2xtf, to: 4ku6ccqgm42sq739vgoyqde9o }
  - { from: 8mhqf0u9rq47b58qysyb133x7, to: z7yj1yflkakyhgjo65dfqnrz3 }
  - { from: 4ku6ccqgm42sq739vgoyqde9o, to: z7yj1yflkakyhgjo65dfqnrz3 }
