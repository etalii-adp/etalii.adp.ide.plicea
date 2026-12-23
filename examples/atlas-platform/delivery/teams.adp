id: 5rq0wkv8n3hda1yt7ue2mgo6j
name: "Teams"
kind: adp/knowledge-org-structure@0.0.1
units:
  - { id: 04tm6yq5vs7jhs5zvclbtrv3d, name: "Atlas Platform", type: organization, lead: "Head of platform", about: "Who builds and runs the platform, and the groups that cut across the teams." }
  - { id: 66l8e939r8k5346wxruffvhzo, name: Data, type: division, parent: 04tm6yq5vs7jhs5zvclbtrv3d, lead: "Data lead" }
  - { id: 3571mwl5fe2bsj2sc11sla2mh, name: "Ingestion team", type: team, parent: 66l8e939r8k5346wxruffvhzo, lead: Priya }
  - { id: 5sy9wv86li7mftpipy5fda5y0, name: "Ontology team", type: team, parent: 66l8e939r8k5346wxruffvhzo, lead: Jonas }
  - { id: 0e52cxb2cvy4g5y24yy5b0725, name: "AI team", type: team, parent: 66l8e939r8k5346wxruffvhzo, lead: Mei }
  - { id: 36t8uz97cvuntsg9mon08trtm, name: "Data platform", type: function, parent: 66l8e939r8k5346wxruffvhzo, about: "A logical unit: what the data teams offer the rest together." }
  - { id: 37g0pjskjy88sq2yc3v3sywf1, name: Products, type: division, parent: 04tm6yq5vs7jhs5zvclbtrv3d, lead: "Product lead" }
  - { id: csv2980m129c9nbev179vw0g6, name: "Portal team", type: team, parent: 37g0pjskjy88sq2yc3v3sywf1, lead: Sanne }
  - { id: dc1swfgri0cz8zydoww4on2sg, name: "Field applications", type: team, parent: 37g0pjskjy88sq2yc3v3sywf1, lead: Omar }
  - { id: b2p07l6tb93ljna4r7z7obs0k, name: Operations, type: division, parent: 04tm6yq5vs7jhs5zvclbtrv3d, lead: "Operations lead" }
  - { id: bscfe4zm451ert32qmlgsxjqb, name: "Delivery team", type: team, parent: b2p07l6tb93ljna4r7z7obs0k, lead: Lars, about: "Owns the release pipelines and the environments." }
  - { id: 9zfxigortzfzuf1rix30plh7a, name: "Release engineer", type: position, parent: bscfe4zm451ert32qmlgsxjqb, lead: Lars }
  - { id: 67jhaslyusfmsyxnca8lhw8su, name: "Site reliability engineer", type: position, parent: bscfe4zm451ert32qmlgsxjqb, lead: Noor }
  - { id: d5nzbobhcl4ztq589evsyzt6w, name: "Platform engineer", type: position, parent: bscfe4zm451ert32qmlgsxjqb }
  - { id: 76o0aq5hjdnrbttkzio1r7vfx, name: "Quality team", type: team, parent: b2p07l6tb93ljna4r7z7obs0k, lead: Ines }
  - { id: 871oifgkub911339fqajhyx5t, name: "Architecture board", type: committee, parent: 04tm6yq5vs7jhs5zvclbtrv3d, about: "Decides what crosses the teams: schemas, the ontology and the platform." }
  - { id: 7rkzi5mjiif5o0ffobd3rqj3x, name: "Outage reporting", type: project, parent: 04tm6yq5vs7jhs5zvclbtrv3d, lead: Sanne, about: "Release 1.0.0: customers report an outage themselves." }
lines:
  - { id: 7ctnll6bttr6n6q8c70vyslv8, from: 3571mwl5fe2bsj2sc11sla2mh, to: 36t8uz97cvuntsg9mon08trtm, type: member }
  - { id: aa118pzzwkz3b8brjn1w2drvf, from: 5sy9wv86li7mftpipy5fda5y0, to: 36t8uz97cvuntsg9mon08trtm, type: member }
  - { id: dasb7jzvelpxyge7ynmyyd5mm, from: 5sy9wv86li7mftpipy5fda5y0, to: 871oifgkub911339fqajhyx5t, type: member }
  - { id: dcyyae873ghrbj7940rq5r8o4, from: csv2980m129c9nbev179vw0g6, to: 7rkzi5mjiif5o0ffobd3rqj3x, type: member }
  - { id: 4sr6ian2yxjmcjad5jtlm3b98, from: 0e52cxb2cvy4g5y24yy5b0725, to: 7rkzi5mjiif5o0ffobd3rqj3x, type: member, label: "triage agent" }
  - { id: 8ulnquqsasyb5k3khrher92u4, from: 76o0aq5hjdnrbttkzio1r7vfx, to: bscfe4zm451ert32qmlgsxjqb, type: works-with }
  - { id: a0dfuw8oonf4udbny9qfw09pa, from: bscfe4zm451ert32qmlgsxjqb, to: 871oifgkub911339fqajhyx5t, type: dotted, label: "reports releases" }
