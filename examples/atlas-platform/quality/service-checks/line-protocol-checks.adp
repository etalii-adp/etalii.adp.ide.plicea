id: bhlozpcgvynfc1zkqd7z9bcti
name: "Line protocol checks"
kind: adp/network-client-tcp@0.0.1
client: 1
requests:
  - { id: 56a232n072ckcqoi27soru4zt, name: "Who runs .energy", description: "The WHOIS service of IANA takes a name on a line and answers in text (RFC 3912).", host: whois.iana.org, port: 43, messages: [{ value: energy }], checks: [{ id: 1fgyrai73h4o53g0e4trpwzym, of: text, is: matches, value: "domain:\\s+ENERGY" }, { id: 3kkg10k4bjpxmrreehedp7apl, of: text, is: contains, value: "organisation:" }] }
  - { id: dlxz8qkjifwwe180rizexhmuk, name: "Time of day at NIST", description: "It says the time as soon as it is connected to, and is sent nothing (RFC 867). NIST asks not to be asked more than once in four seconds.", host: time.nist.gov, port: 13, checks: [{ id: a9tjyj4kyc70ti11481rbcvdd, of: text, is: contains, value: "UTC(NIST)" }] }
  - { id: bs486huckhgjw19xoefgg8qoc, name: "A page over TLS", description: "What HTTP looks like on the line: a request typed by hand over TLS.", host: example.org, port: 443, tls: true, messages: [{ value: "HEAD / HTTP/1.1\nHost: example.org\nConnection: close\n" }], checks: [{ id: 1vpt27rson4lp1csr30g3efez, of: text, is: matches, value: "^HTTP/1\\.1 200" }] }
