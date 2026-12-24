id: 276lrk4lvaurxxkyastr92m94
name: "Meter event feed"
kind: adp/network-client-websockets@0.0.1
client: 1
requests:
  - { id: 3cj7fuxy8agjnmzk4f7nn1uom, name: "Send a meter event", description: "Postman Echo says back every message it is sent.", url: "wss://ws.postman-echo.com/raw", messages: [{ value: "{\"meter\":\"MTR-104233\",\"event\":\"power-restored\"}" }], checks: [{ id: 8nreql8uoovbti52ept4t5bm0, of: json, at: event, is: equals, value: power-restored }, { id: d87hqpxqgcnj9tf5798cn79vm, of: time, is: below, value: "5000" }] }
  - { id: 578ovgeu9eig02fjvgc5me169, name: "Two events in a row", description: "It waits for both messages to come back before it disconnects.", url: "wss://ws.postman-echo.com/raw", messages: [{ value: "{\"meter\":\"MTR-104233\",\"event\":\"power-lost\"}" }, { value: "{\"meter\":\"MTR-104234\",\"event\":\"power-lost\"}" }], answers: 2, checks: [{ id: 84ifwvz855hx9fjybyej8sdv8, of: count, is: equals, value: "2" }, { id: 5dv0qyfwr4467att3hoaqa7p7, of: text, is: contains, value: MTR-104234 }] }
  - { id: 8685ooa76osmg7ypqc9xsi56u, name: "Echo of websocket.org", description: "This service says who answers first, and then says back what it is sent.", url: "wss://echo.websocket.org", messages: [{ value: "Hello from Atlas Platform" }], answers: 2, checks: [{ id: 2eujlnc8plzmvwl1knklbtzlz, of: text, is: contains, value: "Hello from Atlas Platform" }] }
