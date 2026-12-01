# Shared settings of this folder. Committed with the project.
id: 9j9ec87b8m5qmi6nprw8efqt0
name: "Delivery"
kind: adp/structure-area@0.0.1
icon: rocket
accepts: [adp/structure-group]
children:
  - { id: 4zazcjyn380diwty3eeqs8zvg, folder: release-pipelines }
  - { id: 3vjasbpo6xcocb0jnk9do62sy, folder: environments }
canvas:
  - { from: 4zazcjyn380diwty3eeqs8zvg, to: 3vjasbpo6xcocb0jnk9do62sy }
