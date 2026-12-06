# Shared settings of this folder. Committed with the project.
id: 3vjasbpo6xcocb0jnk9do62sy
name: "Environments"
kind: adp/structure-group@0.0.1
accepts: [adp/deployment-environment, adp/structure-group]
children:
  - { id: 5fvpibveqs2tp74j8dbqqt3d8, file: development.env.yaml, name: "Development", kind: adp/deployment-environment@0.0.1 }
  - { id: 42p6bj8kfpk0tn18x9rc8ku39, file: staging.env.yaml, name: "Staging", kind: adp/deployment-environment@0.0.1 }
  - { id: 3a7e8phpunoaepmasfn24pb5t, file: production.env.yaml, name: "Production", kind: adp/deployment-environment@0.0.1 }
