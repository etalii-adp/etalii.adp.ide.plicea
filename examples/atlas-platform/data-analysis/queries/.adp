# Shared settings of this folder. Committed with the project.
id: 3j2qk63l2ef8nphzwf7hb4dsi
name: "Queries"
kind: adp/structure-group@0.0.1
accepts: [adp/data-query-sql, adp/data-query-graphql, adp/data-query-sparql, adp/data-query-cypher, adp/data-query-kql, adp/data-query-promql, adp/structure-group]
children:
  - { id: 83ievngp7v81k73kqln3mheq7, file: peak-load-by-feeder.sql, name: "Peak load by feeder", kind: adp/data-query-sql@0.0.1 }
  - { id: 7svz314xmrkh1crwnlq073vz0, file: meters-without-readings.sql, name: "Meters without readings", kind: adp/data-query-sql@0.0.1 }
  - { id: acyoa7qti795robebi1tela5a, file: open-outages.graphql, name: "Open outages by region", kind: adp/data-query-graphql@0.0.1 }
  - { id: dtq7932ftvxye77f2hmbcuav8, file: overloaded-transformers.rq, name: "Overloaded transformers", kind: adp/data-query-sparql@0.0.1 }
  - { id: avw47i7sb0t165w26ojhwxwa8, file: customers-behind-a-substation.cypher, name: "Customers behind a substation", kind: adp/data-query-cypher@0.0.1 }
  - { id: aab0tioa1lhlda9xlbg6m7ofr, file: late-pipelines.kql, name: "Late pipelines", kind: adp/data-query-kql@0.0.1 }
  - { id: 65y6basy59tu5f9zy8lpgsu0d, file: gateway-error-rate.promql, name: "Gateway error rate", kind: adp/data-query-promql@0.0.1 }
  - { id: 93e844qxscvu1kni3zprq7eyo, file: schema.sql, name: "Schema of the SQL queries", kind: adp/data-query-sql@0.0.1 }
  - { id: ejjbh62wmc2r2h3pyg6aw4ofg, file: schema.graphql, name: "Schema of the Grid API", kind: adp/data-query-graphql@0.0.1 }
  - { id: 3yqddpco4s8ibk3c8sdgneiib, file: schema.kql, name: "Schema of the KQL queries", kind: adp/data-query-kql@0.0.1 }
