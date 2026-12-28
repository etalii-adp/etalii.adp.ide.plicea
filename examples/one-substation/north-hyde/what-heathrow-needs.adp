id: duhneremtojv0r2w3hwx9zkib
name: "What Heathrow needs"
kind: adp/knowledge-cascading-dependency-graph@0.0.1
elements:
  - { id: b5m3ycq6gdehwrzgabm7ld7v9, name: "Transformer 1", x: 0, y: 0, knockout: 25 }
  - { id: 0wi0yr7qgql4i1h8d4x90udg3, name: "Transformer 2", x: 0, y: 130, knockout: 25 }
  - { id: aqmkeye7zxg8ppk96789tc8lp, name: "Transformer 3", x: 0, y: 260, knockout: 25, critical: true }
  - { id: dq0jhbpm04j9s3vvvvjdhrtn2, name: "North Hyde", x: 247, y: 130, knockout: 0, warning: 40 }
  - { id: alhxe8vf9jvb0cljesiznhkqd, name: "Supply B", x: 494, y: -260, knockout: 25 }
  - { id: 408y7w9dsune8ck64d5b1hx5m, name: "Supply C", x: 494, y: -130, knockout: 25 }
  - { id: 40851ybg5lscscx8m5160go91, name: "Supply A", x: 494, y: 0, knockout: 25 }
  - { id: dgoolk94vx9beee422w8cw7js, name: "Homes and shops", x: 494, y: 130, knockout: 25 }
  - { id: 4kvpxue4xgbd1rnlhjf4rzmgg, name: "Five stations", x: 494, y: 260, knockout: 25 }
  - { id: 17gy0ed1n7bnxnnft54hpooq3, name: "Data centres", x: 494, y: 390, knockout: 25, warning: 60 }
  - { id: 8no7m1awlfzercg1x8x2zwzyo, name: "Heathrow open", x: 742, y: -130, knockout: 0, warning: 90 }
  - { id: 2j9kvxjl387uovh0sxwd2liy7, name: "Shared line", x: -264, y: 9, knockout: 25, critical: true }
  - { id: e7g4x60b60nnhnrhlroq0pwll, name: "Own generators", x: 39, y: 427, knockout: 25 }
dependencies:
  - { id: d55w64chriqkhdswkzsy6vnj2, from: b5m3ycq6gdehwrzgabm7ld7v9, to: dq0jhbpm04j9s3vvvvjdhrtn2 }
  - { id: eo9l49g09wk84io3yve2zaf84, from: 0wi0yr7qgql4i1h8d4x90udg3, to: dq0jhbpm04j9s3vvvvjdhrtn2 }
  - { id: 2jbknzlstayk5k603o9alzpwc, from: aqmkeye7zxg8ppk96789tc8lp, to: dq0jhbpm04j9s3vvvvjdhrtn2 }
  - { id: eqm78xn3zyv15ndyk02t1m8oh, from: dq0jhbpm04j9s3vvvvjdhrtn2, to: 40851ybg5lscscx8m5160go91 }
  - { id: 1wfwy3xsp29t7ol5jdvyp3bhu, from: dq0jhbpm04j9s3vvvvjdhrtn2, to: dgoolk94vx9beee422w8cw7js }
  - { id: dl40a4prd5g9w7vzwzm5jt6l0, from: dq0jhbpm04j9s3vvvvjdhrtn2, to: 4kvpxue4xgbd1rnlhjf4rzmgg }
  - { id: bhqayhdpepxijbog7i9gf4vvm, from: dq0jhbpm04j9s3vvvvjdhrtn2, to: 17gy0ed1n7bnxnnft54hpooq3 }
  - { id: aio8lgy6eyutxrpw4b2vtmumq, from: 40851ybg5lscscx8m5160go91, to: 8no7m1awlfzercg1x8x2zwzyo }
  - { id: bpg4e9w4kgwm1i9ml222sqikt, from: alhxe8vf9jvb0cljesiznhkqd, to: 8no7m1awlfzercg1x8x2zwzyo }
  - { id: 1ib9gm6kk1f14tz1iz6vx3yso, from: 408y7w9dsune8ck64d5b1hx5m, to: 8no7m1awlfzercg1x8x2zwzyo }
  - { id: a9k88588gesdqslx498qcemv6, from: 2j9kvxjl387uovh0sxwd2liy7, to: b5m3ycq6gdehwrzgabm7ld7v9 }
  - { id: 5s8xmmrwyngw8g91bx58eotcd, from: 2j9kvxjl387uovh0sxwd2liy7, to: 0wi0yr7qgql4i1h8d4x90udg3 }
  - { id: 8tr89nmjmmedai237ropopa9i, from: e7g4x60b60nnhnrhlroq0pwll, to: 17gy0ed1n7bnxnnft54hpooq3 }
