id: 9aofr8t1mdpwluasrniazdiw9
name: "How late, how loud"
kind: adp/knowledge-tension-graph@0.0.1
values:
  - { id: 9mwf19zedvxv03syajdgh5qpx, name: "Closing time", low: "22:00", high: "03:00", at: 62, decided: true }
  - { id: a85qjqp1qdieydausioceha88, name: Music, low: "off", high: loud, at: 48, decided: true }
  - { id: a3zjmszszfirnnhzzaiyit7pa, name: "How people leave", low: "all at once", high: "bit by bit", at: 90, decided: true }
  - { id: 1ryn8m1uzhqf8k9koefbpvcg1, name: "Noise in the street", low: quiet, high: loud, at: 50 }
  - { id: ee5ycr35lsdtc8bdbt9xy2q75, name: "Tables outside", low: none, high: "the whole square", at: 50 }
  - { id: 1ql9gs1r8oak09q4gquhb2ur7, name: Stewards, low: nobody, high: "on every corner", at: 15 }
parties:
  - { id: 16xu7irxmqh37vff8fhh734vh, name: "Noor and the baby" }
  - { id: c4eeui4km22ge7w8qvuarxp23, name: "Luca, the bar" }
  - { id: e9n466djwg1rglcsoevsuwdq7, name: "The students" }
  - { id: 1voqc35kve2mynde5txter7a7, name: "The ambulance", need: true }
  - { id: 79wnuy8f2k2gg05bk6hdd1n9n, name: "The city" }
wishes:
  - { id: crj3k5xguh668o30kt2wkvtgc, party: c4eeui4km22ge7w8qvuarxp23, value: 9mwf19zedvxv03syajdgh5qpx, wants: 65, room: 14, strength: 5, because: "If I close at eleven, I close for good." }
  - { id: bp5jk9q4myqdwrp1zc1fcma8a, party: c4eeui4km22ge7w8qvuarxp23, value: a85qjqp1qdieydausioceha88, wants: 45, room: 12, strength: 2, because: "Quiet music, empty tables." }
  - { id: 8wlmyw14g3ul8d37djfrkkvkd, party: c4eeui4km22ge7w8qvuarxp23, value: ee5ycr35lsdtc8bdbt9xy2q75, wants: 70, room: 25, strength: 2 }
  - { id: 3tlfnadmixqbtqlt9ecos1gjd, party: e9n466djwg1rglcsoevsuwdq7, value: a85qjqp1qdieydausioceha88, wants: 90, room: 12, strength: 3, because: "Music you can’t hear is no music." }
  - { id: 352a7vxl0eosuq7nd28gwn5a6, party: e9n466djwg1rglcsoevsuwdq7, value: 9mwf19zedvxv03syajdgh5qpx, wants: 90, room: 32, strength: 2 }
  - { id: cg8drq9wd0kysepmw3ooocc5v, party: 1voqc35kve2mynde5txter7a7, value: ee5ycr35lsdtc8bdbt9xy2q75, wants: 30, room: 26, strength: 4, because: "We could not get through." }
  - { id: 4eix7m44xjtfrtvh6h1aoia1t, party: 79wnuy8f2k2gg05bk6hdd1n9n, value: 1ql9gs1r8oak09q4gquhb2ur7, wants: 20, room: 25, strength: 3, because: "Two stewards, for the whole town." }
  - { id: c9rmz0rvucgccgkfzme0dxr8f, party: 16xu7irxmqh37vff8fhh734vh, value: 1ryn8m1uzhqf8k9koefbpvcg1, wants: 22, room: 15, strength: 2 }
influences:
  - { id: 3se6mhhd99421xuirys2eslr3, from: a3zjmszszfirnnhzzaiyit7pa, to: 1ryn8m1uzhqf8k9koefbpvcg1, effect: -65, certainty: likely, claimed: "Last year" }
  - { id: b7r6bdipr8nlnx04k90ezuo7r, from: a85qjqp1qdieydausioceha88, to: 1ryn8m1uzhqf8k9koefbpvcg1, effect: 30, certainty: known }
  - { id: d8fymtul5stkl29zdqx0mjcc5, from: 1ql9gs1r8oak09q4gquhb2ur7, to: 1ryn8m1uzhqf8k9koefbpvcg1, effect: -20, certainty: guess }
attempts:
  - { id: 4no8c01iu1sgdl5oxi6in9slb, name: "One o’clock, bit by bit", settings: [{ value: 9mwf19zedvxv03syajdgh5qpx, at: 62 }, { value: a85qjqp1qdieydausioceha88, at: 48 }, { value: a3zjmszszfirnnhzzaiyit7pa, at: 90 }, { value: ee5ycr35lsdtc8bdbt9xy2q75, at: 50 }, { value: 1ql9gs1r8oak09q4gquhb2ur7, at: 15 }] }
