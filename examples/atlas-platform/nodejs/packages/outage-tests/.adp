# Shared settings of this folder. Committed with the project.
id: 25slhvr1f2vgixaezra1m7kst
name: "Outage tests"
kind: adp/structure-group@0.0.1
accepts: [adp/code-nodejs-project, adp/structure-group]
tools: [adp/code-nodejs-tests]
children:
  - { id: e8b1gin4qooj3yb6xfsynws6q, file: package.json, name: "outage-tests", kind: adp/code-nodejs-project@0.0.1 }
  - { id: 0v4skp7cj6nm0gjuae81n749e, folder: src }
canvas:
  - { place: e8b1gin4qooj3yb6xfsynws6q, x: 0, y: 0 }
  - { place: 0v4skp7cj6nm0gjuae81n749e, x: 255, y: 0 }
