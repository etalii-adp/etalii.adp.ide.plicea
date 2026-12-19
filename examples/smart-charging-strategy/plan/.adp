# Shared settings of this folder. Committed with the project.
id: dzgpchpr2j0ay09ajnvjxge9m
name: "Plan"
kind: adp/structure-area@0.0.1
icon: calendar
accepts: [adp/knowledge-mind-map, adp/gartner-technology-radar, adp/gartner-hype-cycle-graph, adp/knowledge-causal-loop, adp/knowledge-wardley-map, adp/knowledge-base, adp/knowledge-designer, adp/requirements-hierarchical-designer, adp/knowledge-timeline, adp/knowledge-dependency-graph, adp/document-markdown, adp/structure-group]
children:
  - { id: 6na27zobvo2xf4vw4o0xkdhqt, file: smart-charging-requirements.requirements.md, name: "Smart charging requirements", kind: adp/requirements-hierarchical-designer@0.0.1 }
  - { id: dgzx32t3uemb8gyxi0q513wcg, file: rollout-dependencies.dgr, name: "Rollout dependencies", kind: adp/knowledge-dependency-graph@0.0.1 }
  - { id: 83vpel7ngqzz6hu3r20qyb4ya, file: rollout-roadmap.tml, name: "Rollout roadmap", kind: adp/knowledge-timeline@0.0.1 }
canvas:
  - { from: 6na27zobvo2xf4vw4o0xkdhqt, to: dgzx32t3uemb8gyxi0q513wcg }
  - { from: dgzx32t3uemb8gyxi0q513wcg, to: 83vpel7ngqzz6hu3r20qyb4ya }
