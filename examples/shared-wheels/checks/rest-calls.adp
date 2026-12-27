id: 53e3ankbull38eqhj7gw27dk5
name: "REST calls"
kind: adp/network-client-rest@0.0.1
client: 1
requests:
  - { id: 15k17xnangg3gbg8tb5um8icd, name: "Which bikes are there", url: "{{backend}}/bikes", checks: [{ id: 0kyu9w97n0fwmume0hv03dg7m, of: status, is: equals, value: "200" }, { id: 20vepaf3h5cbtj8slnfy40ld1, of: json, at: "[0].name", is: equals, value: "Big Blue" }] }
  - { id: 0gklzdaf3m0gsz8yact08hgc3, name: "Mila books until noon", method: POST, url: "{{backend}}/bookings", send: json, body: "{\n  \"bikeId\": \"big-blue\",\n  \"neighbour\": \"Mila\",\n  \"from\": \"{{day}}T10:00:00Z\",\n  \"until\": \"{{day}}T12:00:00Z\"\n}", checks: [{ id: e8ho3xfbg2rrbbw6zri1rd3ro, of: status, is: equals, value: "201" }, { id: 941hhahl4fs408bez83mljt1e, of: json, at: price, is: equals, value: "5" }] }
  - { id: c8q6ukaq3lsbkp2lz0mhhotay, name: "Noor wants the same hours", method: POST, url: "{{backend}}/bookings", send: json, body: "{\n  \"bikeId\": \"big-blue\",\n  \"neighbour\": \"Noor\",\n  \"from\": \"{{day}}T11:00:00Z\",\n  \"until\": \"{{day}}T13:00:00Z\"\n}", checks: [{ id: 9g5uoh6n8rkpfotjuha1nyomw, of: status, is: equals, value: "409" }, { id: 5wwxg1exrfbubxja5o73jj4t8, of: json, at: refused, is: equals, value: "Big Blue is taken at that time" }] }
  - { id: crkizw7qi0cs6wqm18ll8sqot, name: "Noor starts at noon", method: POST, url: "{{backend}}/bookings", send: json, body: "{\n  \"bikeId\": \"big-blue\",\n  \"neighbour\": \"Noor\",\n  \"from\": \"{{day}}T12:00:00Z\",\n  \"until\": \"{{day}}T14:00:00Z\"\n}", checks: [{ id: 9ni8o7bq0lqhkvm89aj2lwyi1, of: status, is: equals, value: "201" }] }
variables:
  - { id: 1a7ci9z5x5moqegz7my6kfmjk, name: backend, value: "http://localhost:5080" }
  - { id: 3c1pp3h0097fin7ppq5f3vamp, name: day, value: 2030-05-01 }
