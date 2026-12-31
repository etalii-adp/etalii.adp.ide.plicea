id: 8wktymh8m1a2cajs7hk93nxtk
name: "What on time leans on"
kind: adp/knowledge-cascading-dependency-graph@0.0.1
elements:
  - { id: 6g02e51v6do4w4xlwdchzm6kt, name: "Money for ten years", x: 0, y: 60, knockout: 25 }
  - { id: badgp0u2m5yqlszq7fmqxvh88, name: "People who build", x: 0, y: 220, knockout: 25 }
  - { id: 9yrnnelmk8jul101dqlxwlzg8, name: "Works on schedule", x: 0, y: 380, knockout: 25 }
  - { id: 2c8xaf2yib1r4o7eum2dyl4d2, name: "Spare trains", x: 0, y: 600, knockout: 25 }
  - { id: 3n4uo9saqxth6wtd2fo87gn5f, name: "Room at the hubs", x: 0, y: 760, knockout: 25 }
  - { id: 8h8z8qvf6p039i7329tiswimr, name: "New signals", x: 300, y: 220, knockout: 70 }
  - { id: 5vxy9qz6gr0tvo6q5998jrhsm, name: "Fewer faults", x: 600, y: 140, knockout: 25 }
  - { id: 3iqi0it0p22puejp0kh0i5zxu, name: "Room to catch up", x: 600, y: 400, knockout: 25, warning: 60 }
  - { id: 0437k9c2rjb1frnaoxeofscnc, name: "Quick recovery", x: 600, y: 680, knockout: 25, warning: 60 }
  - { id: dve7ho7k4e4vv69g5ha16idfp, name: "On time", x: 900, y: 400, knockout: 34, warning: 70 }
  - { id: 0pkpqvlsigkyhm015qxf7u4ak, name: "Connections", x: 1200, y: 280, knockout: 25 }
  - { id: 246fzcfcvbvnq7kb2zugylv1m, name: "Trust", x: 1200, y: 520, knockout: 25 }
  - { id: eno5j9iwt7athfjb742xujdhr, name: "People take the train", x: 1500, y: 400, knockout: 25 }
dependencies:
  - { id: 6jrc5n6kbup8rq8tp7zbij7yu, from: 6g02e51v6do4w4xlwdchzm6kt, to: 8h8z8qvf6p039i7329tiswimr }
  - { id: 33i1a4ji1nwoine029unw0d1h, from: badgp0u2m5yqlszq7fmqxvh88, to: 8h8z8qvf6p039i7329tiswimr }
  - { id: 87j0c55wqmyyoel9jrqmbamvj, from: 9yrnnelmk8jul101dqlxwlzg8, to: 8h8z8qvf6p039i7329tiswimr }
  - { id: bac7aliui7krbcj7ugwzofr7t, from: 8h8z8qvf6p039i7329tiswimr, to: 5vxy9qz6gr0tvo6q5998jrhsm }
  - { id: 5fie7aua996f18l8760f6saba, from: 8h8z8qvf6p039i7329tiswimr, to: 3iqi0it0p22puejp0kh0i5zxu }
  - { id: 3hkcchq1bhqwcq1funcmy5aqq, from: 3n4uo9saqxth6wtd2fo87gn5f, to: 3iqi0it0p22puejp0kh0i5zxu }
  - { id: e8cq8dn71zierfzcni0sk2bhl, from: 2c8xaf2yib1r4o7eum2dyl4d2, to: 0437k9c2rjb1frnaoxeofscnc }
  - { id: 6718j8jhibpfr8u2cw0jyjyn5, from: 3iqi0it0p22puejp0kh0i5zxu, to: 0437k9c2rjb1frnaoxeofscnc }
  - { id: 4crov1qnpur0cckwnj8fdwast, from: 5vxy9qz6gr0tvo6q5998jrhsm, to: dve7ho7k4e4vv69g5ha16idfp }
  - { id: b3bces4xn2jz6wc3e6ip5utah, from: 3iqi0it0p22puejp0kh0i5zxu, to: dve7ho7k4e4vv69g5ha16idfp }
  - { id: 6iqskr7z35bw3skh5qcvtfvn9, from: 0437k9c2rjb1frnaoxeofscnc, to: dve7ho7k4e4vv69g5ha16idfp }
  - { id: 0gmksnmc6i5as7b6rgcd99usv, from: dve7ho7k4e4vv69g5ha16idfp, to: 0pkpqvlsigkyhm015qxf7u4ak }
  - { id: 8n0220d85763nmjvn5kam1nv1, from: dve7ho7k4e4vv69g5ha16idfp, to: 246fzcfcvbvnq7kb2zugylv1m }
  - { id: 756rn7pv6lxh93vnz2hmnib2b, from: 0pkpqvlsigkyhm015qxf7u4ak, to: eno5j9iwt7athfjb742xujdhr }
  - { id: acmu990cgpbln82ayfu3l3u3n, from: 246fzcfcvbvnq7kb2zugylv1m, to: eno5j9iwt7athfjb742xujdhr }
