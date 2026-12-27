id: 27l7yg5mnpesr3tlttv1devcv
name: "gRPC calls"
kind: adp/network-client-grpc@0.0.1
client: 1
requests:
  - { id: 1w8vwkrxahto3mjkzmreehglb, name: "Which bikes are there", address: "{{backend}}", method: wheels.WheelsService/ListBikes, messages: [{ value: "{}" }], tls: false, checks: [{ id: 3olb1u71ha1uf0lx48ha4rrbf, of: status, is: equals, value: OK }, { id: dcjqsnsww9bmpm2tjonmshpyv, of: json, at: "bikes[0].name", is: equals, value: "Big Blue" }] }
  - { id: c8bgkyz02c4talibbnz4n9wmi, name: "A third one, too late", address: "{{backend}}", method: wheels.WheelsService/Book, messages: [{ value: "{\n  \"bikeId\": \"big-blue\",\n  \"neighbour\": \"Sam\",\n  \"from\": \"{{day}}T13:00:00Z\",\n  \"until\": \"{{day}}T15:00:00Z\"\n}" }], tls: false, checks: [{ id: 99zxezqx1ga4zx74prbyew09l, of: status, is: equals, value: OK }, { id: 1g99voqvhjg57qk50v4vlelch, of: json, at: refused, is: equals, value: "Big Blue is taken at that time" }] }
  - { id: 2yu8wtms9kjhjbbqn292gco2l, name: "The lock asks for Mila", address: "{{backend}}", method: wheels.WheelsService/OpenLock, messages: [{ value: "{\n  \"bikeId\": \"old-red\",\n  \"neighbour\": \"Mila\"\n}" }], tls: false, checks: [{ id: 34li7o5i5xchxedfjnfc0ece6, of: status, is: equals, value: OK }, { id: bgpyuubumwnhszmu8vdfyk5z7, of: json, at: opened, is: equals, value: "true" }] }
variables:
  - { id: 01sdmongi0sj6x996bm9tfw1a, name: backend, value: "localhost:5081" }
  - { id: apgwjjoan0y6y05rgj7r1zs8y, name: day, value: 2030-05-01 }
