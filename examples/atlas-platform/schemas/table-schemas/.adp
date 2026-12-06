# Shared settings of this folder. Committed with the project.
id: 5a1uqnf84opnfeb782uqoizym
name: "Table schemas"
kind: adp/structure-group@0.0.1
accepts: [adp/data-schema, adp/structure-group]
children:
  - { id: 1cqjglnwipzmq89jc3x1xswtd, file: bronze-meter-readings.schema.json, name: "Bronze meter readings", kind: adp/data-schema@0.0.1 }
  - { id: cdu6p7huebfg3pgjb6o0abnw5, file: silver-meter-readings.schema.json, name: "Silver meter readings", kind: adp/data-schema@0.0.1 }
  - { id: a3jqbcpp8cmqdnprr46yy4g9a, file: silver-telemetry.schema.json, name: "Silver telemetry", kind: adp/data-schema@0.0.1 }
