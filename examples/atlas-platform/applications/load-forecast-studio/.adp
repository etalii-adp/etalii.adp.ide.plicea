# Shared settings of this folder. Committed with the project.
id: b6j48d9xl8cbwqd4iq2u5ooy0
name: "Load Forecast Studio"
kind: adp/code-python-solution@0.0.1
accepts: [adp/code-python-project, adp/structure-group]
tools: [adp/code-python-tests]
children:
  - { id: 04hmd2i9aq70wth7m6e1j2yul, folder: applications }
  - { id: dler4yu7yxwgr6oigpvfhskos, folder: packages }
canvas:
  - { place: 04hmd2i9aq70wth7m6e1j2yul, x: 0, y: 0 }
  - { place: dler4yu7yxwgr6oigpvfhskos, x: 255, y: 0 }
  - { from: 04hmd2i9aq70wth7m6e1j2yul, to: dler4yu7yxwgr6oigpvfhskos }
