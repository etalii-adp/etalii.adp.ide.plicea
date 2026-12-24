id: bhlozpcgvynfc1zkqd7z9bcti
name: "Line protocol checks"
kind: adp/network-client-tcp@0.0.1
client: 1
requests:
  - { id: 56a232n072ckcqoi27soru4zt, name: "Who runs .energy", description: "The WHOIS service of IANA takes a name on a line and answers in text (RFC 3912).", host: whois.iana.org, port: 43, messages: [{ value: energy }], checks: [{ id: 1fgyrai73h4o53g0e4trpwzym, of: text, is: matches, value: "domain:\\s+ENERGY" }, { id: 3kkg10k4bjpxmrreehedp7apl, of: text, is: contains, value: "organisation:" }] }
  - { id: emr60dwrp6nt63hiiqovwx4ox, name: "Greeting of an FTP server", description: "The FTP server of GNU speaks first: it is connected to and sent nothing, and says that it is ready (RFC 959).", host: ftp.gnu.org, port: 21, quiet: 1000, checks: [{ id: 2oeiob8shzs3nmyh8i4y2tc9b, of: text, is: matches, value: "^220[ -]" }] }
  - { id: bs486huckhgjw19xoefgg8qoc, name: "A page over TLS", description: "What HTTP looks like on the line: a request typed by hand over TLS.", host: example.org, port: 443, tls: true, messages: [{ value: "HEAD / HTTP/1.1\nHost: example.org\nConnection: close\n" }], checks: [{ id: 1vpt27rson4lp1csr30g3efez, of: text, is: matches, value: "^HTTP/1\\.1 200" }] }
