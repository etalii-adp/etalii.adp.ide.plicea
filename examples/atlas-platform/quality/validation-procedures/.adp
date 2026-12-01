# Shared settings of this folder. Committed with the project.
id: 9h8srngt2etb4rxtaj6va0uus
name: "Validation procedures"
kind: adp/structure-group@0.0.1
accepts: [adp/quality-procedure, adp/structure-group]
children:
  - { id: 128lzffgb0fiieh3j1qlaeg7q, file: data-quality-rules.procedure.ded, name: "Data quality rules", kind: adp/quality-procedure@0.0.1 }
  - { id: 6bwr86lc94y803nz6givdd64p, file: ontology-conformance.procedure.ded, name: "Ontology conformance", kind: adp/quality-procedure@0.0.1 }
  - { id: 6nzunn6t11wkbuda6yxgk1k08, file: load-test.procedure.ded, name: "Load test", kind: adp/quality-procedure@0.0.1 }
  - { id: 9dkq7y9joxr7brzyevcz9l0p6, file: release-readiness.procedure.ded, name: "Release readiness", kind: adp/quality-procedure@0.0.1 }
