# Shared settings of this folder. Committed with the project.
id: 4zazcjyn380diwty3eeqs8zvg
name: "Release pipelines"
kind: adp/structure-group@0.0.1
accepts: [adp/deployment-release, adp/structure-group]
children:
  - { id: 7vqw2cgafd0cx7dvkm7n1lpsm, folder: build-and-verify }
  - { id: 10mwqm5e9dqrttw4pnpky3ua8, folder: deploy-to-staging }
  - { id: 8cbhy6xl3l7pgfymg6tqmq2gj, folder: deploy-to-production }
