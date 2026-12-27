# Shared settings of this folder. Committed with the project.
id: 5njfb2y9ehgo6hphgs04gyqwn
name: "What we know"
kind: adp/structure-area@0.0.1
icon: database
accepts: [adp/knowledge-designer, adp/document-markdown, adp/structure-group]
children:
  - { id: 2kecgb0njjkuxiw0veqwjx2gt, file: technologies.adp }
  - { id: e4rbo5dxyu1mhaues6xdi0me2, file: metrics.adp }
  - { id: 4gusy6ow0o54f4yixfux32bki, file: companies.adp }
canvas:
  - { place: 2kecgb0njjkuxiw0veqwjx2gt, x: 0, y: 0 }
  - { place: e4rbo5dxyu1mhaues6xdi0me2, x: 300, y: -90 }
  - { place: 4gusy6ow0o54f4yixfux32bki, x: 300, y: 90 }
  - { from: e4rbo5dxyu1mhaues6xdi0me2, to: 2kecgb0njjkuxiw0veqwjx2gt }
  - { from: 4gusy6ow0o54f4yixfux32bki, to: 2kecgb0njjkuxiw0veqwjx2gt }
