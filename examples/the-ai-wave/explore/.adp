# Shared settings of this folder. Committed with the project.
id: dymmuoku8tkj7rlvsj94f0wan
name: "Explore"
kind: adp/structure-area@0.0.1
icon: compass
accepts: [adp/knowledge-mind-map, adp/gartner-hype-cycle-graph, adp/knowledge-causal-loop, adp/analysis-map, adp/data-gis-geojson, adp/knowledge-designer, adp/document-markdown, adp/structure-group]
children:
  - { id: 7bw2rq0espyolddr9y818s2nw, file: how-ai-got-here.mm, name: "How AI got here", kind: adp/knowledge-mind-map@0.0.1 }
  - { id: ez54gudrk8pkwz51qxl52y671, file: ai-hype-cycle.ghg, name: "AI hype cycle", kind: adp/gartner-hype-cycle-graph@0.0.1 }
  - { id: 11nmitxif7t650uab814v6hnf, file: the-ai-flywheel.cld, name: "The AI flywheel", kind: adp/knowledge-causal-loop@0.0.1 }
canvas:
  - { place: 7bw2rq0espyolddr9y818s2nw, x: 0, y: 0 }
  - { place: ez54gudrk8pkwz51qxl52y671, x: 300, y: 0 }
  - { place: 11nmitxif7t650uab814v6hnf, x: 600, y: 0 }
  - { from: 7bw2rq0espyolddr9y818s2nw, to: ez54gudrk8pkwz51qxl52y671 }
  - { from: ez54gudrk8pkwz51qxl52y671, to: 11nmitxif7t650uab814v6hnf }
