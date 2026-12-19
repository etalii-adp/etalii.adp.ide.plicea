# Shared settings of this folder. Committed with the project.
id: 9xgxi65tj4jo94uzeyuagh4yv
name: "Decide"
kind: adp/structure-area@0.0.1
icon: balance
accepts: [adp/knowledge-mind-map, adp/gartner-technology-radar, adp/gartner-hype-cycle-graph, adp/knowledge-causal-loop, adp/knowledge-wardley-map, adp/knowledge-base, adp/knowledge-designer, adp/requirements-hierarchical-designer, adp/knowledge-timeline, adp/knowledge-dependency-graph, adp/document-markdown, adp/structure-group]
children:
  - { id: e1fx07128nf05ikycjfls0elp, file: charging-value-chain.owm, name: "Charging value chain", kind: adp/knowledge-wardley-map@0.0.1 }
  - { id: 6zpwr0v5jl80kf2y0nms439sz, file: decision-log.kb.yaml, name: "Decision log", kind: adp/knowledge-base@0.0.1 }
canvas:
  - { from: e1fx07128nf05ikycjfls0elp, to: 6zpwr0v5jl80kf2y0nms439sz }
