# Shared settings of this folder. Committed with the project.
id: 2em3vqfhwi709do2fi3nn8869
name: "Smart Charging Strategy"
kind: adp/structure-solution@0.0.1
accepts: [adp/structure-area, adp/structure-group, adp/document-markdown]
children:
  - { id: 0im5gyddv6wyd9d85j728yhei, folder: knowledge }
  - { id: 4f4byw3ey4uzrishggmq6nnmq, folder: explore }
  - { id: 9xgxi65tj4jo94uzeyuagh4yv, folder: decide }
  - { id: dzgpchpr2j0ay09ajnvjxge9m, folder: plan }
  - { id: da7iidejwrrlasdc4cnjyps54, file: read-me-first.md, name: "Read me first", kind: adp/document-markdown@0.0.1 }
canvas:
  - { place: da7iidejwrrlasdc4cnjyps54, x: 0, y: -150 }
  - { place: 4f4byw3ey4uzrishggmq6nnmq, x: 0, y: 20 }
  - { place: 9xgxi65tj4jo94uzeyuagh4yv, x: 290, y: 20 }
  - { place: dzgpchpr2j0ay09ajnvjxge9m, x: 580, y: 20 }
  - { place: 0im5gyddv6wyd9d85j728yhei, x: 290, y: 200 }
  - { from: 4f4byw3ey4uzrishggmq6nnmq, to: 9xgxi65tj4jo94uzeyuagh4yv }
  - { from: 9xgxi65tj4jo94uzeyuagh4yv, to: dzgpchpr2j0ay09ajnvjxge9m }
  - { from: 0im5gyddv6wyd9d85j728yhei, to: 9xgxi65tj4jo94uzeyuagh4yv }
  - { note: 2eajze1rbefilutjb99bnifz4, by: "Priya Nair", at: "2026-11-29T14:10:00.000Z", colour: yellow, box: { x: 290, y: -160, width: 270, height: 130 }, text: "**From thinking to doing**\nExplore what could be done, decide what will be done, and plan it.\nEach tool *leads to* the ones it builds on." }
