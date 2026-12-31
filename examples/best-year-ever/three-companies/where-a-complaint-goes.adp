id: chniow31qthfcvl893p2s91df
name: "Where a complaint goes"
kind: adp/process-sankey@0.0.1
sankey: 1
format: "{value}"
nodes:
  - { id: e2dsdzs72kshm0iry2y4w0odo, name: "100 complaints in 2025", color: slate }
  - { id: 2bwy72fhwiwuy8mwyce5lzl0x, name: "100 complaints in 2026", color: slate }
  - { id: 43uu743rjl5ei9fcnbdthrx5k, name: "A person, 2025", color: blue }
  - { id: 1tavrzdzicp3idwsxg16rysud, name: "The robot, 2025", color: purple }
  - { id: 66qqdsve4dht80nlaam23gex7, name: "The robot, 2026", color: purple }
  - { id: 35t8v9tgj4qr4opm4vbdlsm20, name: "A person, 2026", color: blue }
  - { id: 4ydbybhs3oyckj76axez05cw1, name: "71 helped, 2025", color: green }
  - { id: dq2zv1yfp6ambzhls7fa4ypby, name: "11 opened again, 2025", color: orange }
  - { id: dqvjjeg3hklunxm9ujukta9o8, name: "18 gave up, 2025", color: red }
  - { id: 4xicyx77omi3otwi5iosv5tmo, name: "27 helped, 2026", color: green }
  - { id: bdcalm0yfp1e75omgcgs7iffk, name: "46 opened again, 2026", color: orange }
  - { id: 6np57e8qttmy48smq0vh7de3b, name: "27 gave up, 2026", color: red }
flows:
  - { id: 2sog7z9kcvjrz13j7xmzor2ef, from: e2dsdzs72kshm0iry2y4w0odo, to: 43uu743rjl5ei9fcnbdthrx5k, value: 92 }
  - { id: bva3g0llu5yjd490wzav9xc97, from: e2dsdzs72kshm0iry2y4w0odo, to: 1tavrzdzicp3idwsxg16rysud, value: 8 }
  - { id: df75u6wm9zf75t08t6pa1r78u, from: 43uu743rjl5ei9fcnbdthrx5k, to: 4ydbybhs3oyckj76axez05cw1, value: 69 }
  - { id: 9gy3wfukhkj8vo8sbfkh1ymld, from: 43uu743rjl5ei9fcnbdthrx5k, to: dq2zv1yfp6ambzhls7fa4ypby, value: 7 }
  - { id: cvowygawdlk41prjktnkmu771, from: 43uu743rjl5ei9fcnbdthrx5k, to: dqvjjeg3hklunxm9ujukta9o8, value: 16 }
  - { id: ec8skvw8m41dh31zeefsiduen, from: 1tavrzdzicp3idwsxg16rysud, to: 4ydbybhs3oyckj76axez05cw1, value: 2 }
  - { id: eet35cr266cdf0myradk6t5el, from: 1tavrzdzicp3idwsxg16rysud, to: dq2zv1yfp6ambzhls7fa4ypby, value: 4 }
  - { id: 3sl2hj15fd6sr2rig4alxknn0, from: 1tavrzdzicp3idwsxg16rysud, to: dqvjjeg3hklunxm9ujukta9o8, value: 2 }
  - { id: 2e5wzzuz5gifp2c56jff97czn, from: 2bwy72fhwiwuy8mwyce5lzl0x, to: 66qqdsve4dht80nlaam23gex7, value: 83 }
  - { id: 6tjrz70pn3tdto68dgi7mo1kj, from: 2bwy72fhwiwuy8mwyce5lzl0x, to: 35t8v9tgj4qr4opm4vbdlsm20, value: 17 }
  - { id: exfmdqc9e8ec4dsh0zbmrcaxb, from: 66qqdsve4dht80nlaam23gex7, to: 4xicyx77omi3otwi5iosv5tmo, value: 15 }
  - { id: adx3fym7slddw7fkrbgqx7nq7, from: 66qqdsve4dht80nlaam23gex7, to: bdcalm0yfp1e75omgcgs7iffk, value: 41 }
  - { id: 51hcfafbb14f1r65skuur9g95, from: 66qqdsve4dht80nlaam23gex7, to: 6np57e8qttmy48smq0vh7de3b, value: 27 }
  - { id: bxn3yz23yajzzkrm2y0dtd1ff, from: 35t8v9tgj4qr4opm4vbdlsm20, to: 4xicyx77omi3otwi5iosv5tmo, value: 12 }
  - { id: c1rtl74bebcocv32px60kvdo9, from: 35t8v9tgj4qr4opm4vbdlsm20, to: bdcalm0yfp1e75omgcgs7iffk, value: 5 }
