id: 1b8uyiolqb9saqvog5k9dfe10
name: "Clock and name lookups"
kind: adp/network-client-udp@0.0.1
client: 1
requests:
  - { id: 9uh6fh9mvr48wneoe52d9ff4t, name: "Network time", description: "NTP keeps the clocks of the meters right: 48 bytes, of which the first says that a client asks (RFC 5905). An answer begins with 1c or 24: no warning, version 3 or 4, from a server.", host: time.cloudflare.com, port: 123, messages: [{ value: "1b 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00", as: hex }], checks: [{ id: em7kc9z58ri0y0wb28kdxh69y, of: size, is: equals, value: "48" }, { id: 0t5rr86jnpyx5dizlnqy7iqpg, of: hex, is: matches, value: "^(1c|24)" }] }
  - { id: dtf645euv1b3igye2cvx1wd7e, name: "Look up the meter gateway", description: "A DNS question in its bytes (RFC 1035): an id (2a01), one question, the name example.org, its type A. The answer begins with the same id and says that nothing went wrong.", host: 1.1.1.1, port: 53, messages: [{ value: "2a 01 01 00 00 01 00 00 00 00 00 00 07 65 78 61 6d 70 6c 65 03 6f 72 67 00 00 01 00 01", as: hex }], checks: [{ id: 0a6giylqdr2fxe43sv4mtd97w, of: hex, is: matches, value: "^2a 01 8[15] [8a]0" }, { id: cp0uq5t9k5mlfjos1tkortu64, of: time, is: below, value: "2000" }] }
