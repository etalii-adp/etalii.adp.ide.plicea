// Who loses power when a substation fails, and by which feeder
MATCH (s:Substation {name: $substation})-[:SUPPLIES]->(f:Feeder)
MATCH (f)-[:SERVES*1..3]->(p:ServicePoint)<-[:LIVES_AT]-(c:Customer)
RETURN f.code AS feeder,
       count(DISTINCT c) AS customers,
       collect(DISTINCT p.address)[..5] AS addresses
ORDER BY customers DESC
