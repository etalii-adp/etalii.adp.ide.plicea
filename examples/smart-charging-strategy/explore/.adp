# Shared settings of this folder. Committed with the project.
id: 4f4byw3ey4uzrishggmq6nnmq
name: "Explore"
kind: adp/structure-area@0.0.1
icon: compass
accepts: [adp/knowledge-mind-map, adp/gartner-technology-radar, adp/gartner-hype-cycle-graph, adp/knowledge-causal-loop, adp/knowledge-wardley-map, adp/knowledge-base, adp/knowledge-designer, adp/knowledge-scribbles, adp/requirements-hierarchical-designer, adp/knowledge-timeline, adp/knowledge-dependency-graph, adp/document-markdown, adp/structure-group]
children:
  - { id: 1wmsgfsbbhtks529ck3iaylv3, file: congestion-dynamics.cld, name: "Congestion dynamics", kind: adp/knowledge-causal-loop@0.0.1 }
  - { id: 4b45yc0pbvy1clhrchswqvaky, file: technology-hype-cycle.ghg, name: "Technology hype cycle", kind: adp/gartner-hype-cycle-graph@0.0.1 }
  - { id: 8f9inpyzzp7zkb8kfb305phvn, file: global-technology-radar.radar.yaml, name: "Global technology radar", kind: adp/gartner-technology-radar@0.0.1 }
  - { id: 32j9m7wcwxkj930yi065jviin, file: charging-options.mm, name: "Charging options", kind: adp/knowledge-mind-map@0.0.1 }
  - { id: 5t0r8w3j6y1f9g2a7l4e0u5i3, file: charging-day.adp }
canvas:
  - { place: 1wmsgfsbbhtks529ck3iaylv3, x: 0, y: 0 }
  - { place: 8f9inpyzzp7zkb8kfb305phvn, x: 0, y: 150 }
  - { place: 4b45yc0pbvy1clhrchswqvaky, x: -300, y: 150 }
  - { place: 32j9m7wcwxkj930yi065jviin, x: 300, y: 75 }
  - { place: 5t0r8w3j6y1f9g2a7l4e0u5i3, x: 300, y: 225 }
  - { from: 1wmsgfsbbhtks529ck3iaylv3, to: 32j9m7wcwxkj930yi065jviin }
  - { from: 8f9inpyzzp7zkb8kfb305phvn, to: 32j9m7wcwxkj930yi065jviin }
  - { from: 4b45yc0pbvy1clhrchswqvaky, to: 8f9inpyzzp7zkb8kfb305phvn }
