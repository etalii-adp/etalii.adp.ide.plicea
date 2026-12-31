id: bm2z6r3iggp94ab33a09ujkg6
name: "What the meters may tell"
kind: adp/knowledge-tension-graph@0.0.1
values:
  - { id: 8qnbt1j9lwpz7h80r5gw7g9ta, name: "Detail of the readings", low: "a day", high: "a minute", at: 70, decided: true }
  - { id: cozvoxjryu366kr6ctu91c6xy, name: "How long they are kept", low: "a month", high: "ten years", at: 60 }
  - { id: 1rqjw2ett34yj2g3bdsfoobb4, name: "Who may see them", low: "the household", high: everyone, at: 45 }
  - { id: 7kgckhxjlbms1vzny8umrbu0f, name: "Forecast error", low: small, high: large, at: 50 }
  - { id: aw8crir965uq2jwo2556eyotc, name: "Trust in the dashboards", low: low, high: high, at: 50 }
  - { id: 0vt1z1v5wkggofx0fhdzhkvr7, name: "Cost of storage", low: low, high: high, at: 50 }
parties:
  - { id: 8y9ur2fxpsf21ljjsj2qg3ejf, name: Households }
  - { id: eivjl2ss9qksd9ag1hbgkaz7t, name: "Grid operations" }
  - { id: 0e52cxb2cvy4g5y24yy5b0725, name: "AI team" }
  - { id: c1y7d3nld7qcatvo5vsxuskem, name: "The city" }
  - { id: 6acxruqmhf950xt5owkm1btdh, name: Finance }
  - { id: 4j9c1l8g9t8w3uj4h44fiyjn8, name: Privacy, need: true }
wishes:
  - { id: czod98qxr53hoyrvgfn53psjo, party: 8y9ur2fxpsf21ljjsj2qg3ejf, value: 8qnbt1j9lwpz7h80r5gw7g9ta, wants: 20, room: 15, strength: 4, because: "A reading a minute says when somebody is at home." }
  - { id: c5oftwugk1h5l5qaqjgs0h5xk, party: 8y9ur2fxpsf21ljjsj2qg3ejf, value: aw8crir965uq2jwo2556eyotc, wants: 80, room: 20, strength: 2, because: "They pay by it." }
  - { id: e90gi31s7pj2xoz403gd8bcu1, party: eivjl2ss9qksd9ag1hbgkaz7t, value: 8qnbt1j9lwpz7h80r5gw7g9ta, wants: 85, room: 15, strength: 3, because: "A cable is overloaded within minutes." }
  - { id: 903s5nteiodttr9i8tcwy4xck, party: eivjl2ss9qksd9ag1hbgkaz7t, value: 7kgckhxjlbms1vzny8umrbu0f, wants: 15, room: 20, strength: 4, because: "The switching plan of the evening rests on the forecast." }
  - { id: 7og67v2qmlmhflxkr79r4wj2c, party: 0e52cxb2cvy4g5y24yy5b0725, value: cozvoxjryu366kr6ctu91c6xy, wants: 85, room: 20, strength: 2, because: "A model needs several winters." }
  - { id: ctttve7wva45fsb0jyhdtsw44, party: 0e52cxb2cvy4g5y24yy5b0725, value: 8qnbt1j9lwpz7h80r5gw7g9ta, wants: 70, room: 20, strength: 2 }
  - { id: e6nolql7s0v3cz67u8o51mbo3, party: c1y7d3nld7qcatvo5vsxuskem, value: 1rqjw2ett34yj2g3bdsfoobb4, wants: 80, room: 15, strength: 2, because: "Streets are planned with what they use." }
  - { id: 1pgapfyd37xlioo74xt84rlht, party: 6acxruqmhf950xt5owkm1btdh, value: 0vt1z1v5wkggofx0fhdzhkvr7, wants: 25, room: 20, strength: 3, because: "Storage grows every month." }
  - { id: 7jyxej2a1nvdk0j73l6iqhemj, party: 4j9c1l8g9t8w3uj4h44fiyjn8, value: cozvoxjryu366kr6ctu91c6xy, wants: 20, room: 15, strength: 4, because: "No longer than the purpose asks." }
  - { id: alvuume77uy4k4tj0deryc3nm, party: 4j9c1l8g9t8w3uj4h44fiyjn8, value: 1rqjw2ett34yj2g3bdsfoobb4, wants: 15, room: 20, strength: 4 }
influences:
  - { id: bl6fa5g1chfx4ycq282gbkgwb, from: 8qnbt1j9lwpz7h80r5gw7g9ta, to: 7kgckhxjlbms1vzny8umrbu0f, effect: -60, certainty: likely, claimed: "AI team" }
  - { id: 0t0gpv0jd8r7kcsafifobaghn, from: cozvoxjryu366kr6ctu91c6xy, to: 7kgckhxjlbms1vzny8umrbu0f, effect: -30, certainty: guess }
  - { id: 0wozvorjje1yobibf23e7jmuy, from: 7kgckhxjlbms1vzny8umrbu0f, to: aw8crir965uq2jwo2556eyotc, effect: -60, certainty: likely }
  - { id: da6tjsa3r55a2fb7xu4sdh9uy, from: 1rqjw2ett34yj2g3bdsfoobb4, to: aw8crir965uq2jwo2556eyotc, effect: 30, certainty: guess, claimed: "The city" }
  - { id: 498ty372n4tytxhs64cg66nkd, from: 8qnbt1j9lwpz7h80r5gw7g9ta, to: 0vt1z1v5wkggofx0fhdzhkvr7, effect: 50, certainty: known }
  - { id: 1xrzl0ta64oyogdc7m1l1fnd6, from: cozvoxjryu366kr6ctu91c6xy, to: 0vt1z1v5wkggofx0fhdzhkvr7, effect: 40, certainty: known }
attempts:
  - { id: asf9k0nej3qn2btpp3obfi77p, name: "Everything, for ten years", settings: [{ value: 8qnbt1j9lwpz7h80r5gw7g9ta, at: 95 }, { value: cozvoxjryu366kr6ctu91c6xy, at: 90 }, { value: 1rqjw2ett34yj2g3bdsfoobb4, at: 60 }] }
  - { id: axc9aejr483i5sbl4tmd156nn, name: "What the law asks", settings: [{ value: 8qnbt1j9lwpz7h80r5gw7g9ta, at: 25 }, { value: cozvoxjryu366kr6ctu91c6xy, at: 20 }, { value: 1rqjw2ett34yj2g3bdsfoobb4, at: 15 }] }
  - { id: b5k9tpmalk5okf2q5waiwsfga, name: "Fine, but short", settings: [{ value: 8qnbt1j9lwpz7h80r5gw7g9ta, at: 85 }, { value: cozvoxjryu366kr6ctu91c6xy, at: 30 }, { value: 1rqjw2ett34yj2g3bdsfoobb4, at: 0 }] }
  - { id: 7ax7nyrnkjxnmypwqkz3f54wh, name: "Open to the city", settings: [{ value: 8qnbt1j9lwpz7h80r5gw7g9ta, at: 70 }, { value: cozvoxjryu366kr6ctu91c6xy, at: 65 }, { value: 1rqjw2ett34yj2g3bdsfoobb4, at: 65 }] }
