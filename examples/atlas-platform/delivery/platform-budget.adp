id: 44y9ifknh0entujdu0az09346
name: "Platform budget"
kind: adp/process-sankey@0.0.1
sankey: 1
format: "€{value}k"
nodes:
  - { id: 2wq1praevcl0qc3hy5yy5wvqk, name: "Grid modernisation programme", color: blue }
  - { id: 451pxm2otqjtg8f1vocui0gg3, name: "IT base budget", color: slate }
  - { id: dqy7jlxgy3winxo9qww765prk, name: "Innovation subsidy", color: green, note: "ends next year" }
  - { id: 1ucv67xyczd9f0emvwyz44k9s, name: "Platform budget", color: teal, description: "What the platform may spend this year." }
  - { id: ar2xi83dabt6ferkvl6ikauc2, name: Data, color: purple }
  - { id: 2pqnglcglxuf45hhelp4cqgn8, name: AI, color: purple }
  - { id: 2psohpwl26iogxnbxyu9cdo90, name: "Portal and applications", color: purple }
  - { id: 4zkr7oe5f5x169tqsbk2b0c1q, name: "Delivery and quality", color: purple }
  - { id: 7tacb0vaqjafvkmmg18h9rccn, name: "Shared services", color: purple }
  - { id: aty9vnkiffbit803vtg042xeg, name: People, color: orange }
  - { id: 6br9hxbkb595od9qrccp8d3ws, name: "Cloud services", color: yellow }
  - { id: 69eep86m837zt3fsuhlotreo2, name: Licences, color: pink }
  - { id: d87f2c6ud2wt29cx5wviu752n, name: Training, color: lime }
flows:
  - { id: bozj638lsfgh8i8gw5lm6zkqc, from: 2wq1praevcl0qc3hy5yy5wvqk, to: 1ucv67xyczd9f0emvwyz44k9s, value: 2400 }
  - { id: 27ceckcjmh1e32aiuuxrzay4g, from: 451pxm2otqjtg8f1vocui0gg3, to: 1ucv67xyczd9f0emvwyz44k9s, value: 1800 }
  - { id: bv3f5fo846cyrdrkxjwhudosg, from: dqy7jlxgy3winxo9qww765prk, to: 1ucv67xyczd9f0emvwyz44k9s, value: 600 }
  - { id: 3nta72khqi1ltse1tpj3laauz, from: 1ucv67xyczd9f0emvwyz44k9s, to: ar2xi83dabt6ferkvl6ikauc2, value: 1300 }
  - { id: 9hp8wogls91deldzmb6m8ltyb, from: 1ucv67xyczd9f0emvwyz44k9s, to: 2pqnglcglxuf45hhelp4cqgn8, value: 900 }
  - { id: b6vxe57s2bb1ad9a1eocjjvdw, from: 1ucv67xyczd9f0emvwyz44k9s, to: 2psohpwl26iogxnbxyu9cdo90, value: 1100 }
  - { id: 9cdh7i8ispw9o22vbxqxvp9xd, from: 1ucv67xyczd9f0emvwyz44k9s, to: 4zkr7oe5f5x169tqsbk2b0c1q, value: 700 }
  - { id: ajjrcrrkz2c4mu2zqupimyt9q, from: 1ucv67xyczd9f0emvwyz44k9s, to: 7tacb0vaqjafvkmmg18h9rccn, value: 800 }
  - { id: a0bj24qzb5gluw6mc9mpc7qja, from: ar2xi83dabt6ferkvl6ikauc2, to: aty9vnkiffbit803vtg042xeg, value: 1000 }
  - { id: 72wuk7pha4pquebtsy82eihqk, from: ar2xi83dabt6ferkvl6ikauc2, to: 6br9hxbkb595od9qrccp8d3ws, value: 300 }
  - { id: 6ff9643mafd6ayi6127lsr1nh, from: 2pqnglcglxuf45hhelp4cqgn8, to: aty9vnkiffbit803vtg042xeg, value: 600 }
  - { id: apt66p540ms6h97txdc62bl1f, from: 2pqnglcglxuf45hhelp4cqgn8, to: 6br9hxbkb595od9qrccp8d3ws, value: 250 }
  - { id: 08r8fc8qn3aatq5ew29h2001r, from: 2pqnglcglxuf45hhelp4cqgn8, to: d87f2c6ud2wt29cx5wviu752n, value: 50 }
  - { id: ewqhrn4gkhzeefjb70d2rhqen, from: 2psohpwl26iogxnbxyu9cdo90, to: aty9vnkiffbit803vtg042xeg, value: 900 }
  - { id: b362sfiuvupu26isw54xm2758, from: 2psohpwl26iogxnbxyu9cdo90, to: 69eep86m837zt3fsuhlotreo2, value: 150 }
  - { id: agp6xuvykqps00vqpmol0jh3n, from: 2psohpwl26iogxnbxyu9cdo90, to: d87f2c6ud2wt29cx5wviu752n, value: 50 }
  - { id: conl0gkwhgy509gl27htc6s6q, from: 4zkr7oe5f5x169tqsbk2b0c1q, to: aty9vnkiffbit803vtg042xeg, value: 600 }
  - { id: b5ygotlz9f9ih2mvhvuakqrpj, from: 4zkr7oe5f5x169tqsbk2b0c1q, to: d87f2c6ud2wt29cx5wviu752n, value: 100 }
  - { id: 8luusliv79z82qhq5rct8qnxj, from: 7tacb0vaqjafvkmmg18h9rccn, to: 6br9hxbkb595od9qrccp8d3ws, value: 450 }
  - { id: 6xvyee9ol80h0owubwe4om7zr, from: 7tacb0vaqjafvkmmg18h9rccn, to: 69eep86m837zt3fsuhlotreo2, value: 250 }
  - { id: 92nevhlglv1o58dk5pwn2d4w6, from: 7tacb0vaqjafvkmmg18h9rccn, to: d87f2c6ud2wt29cx5wviu752n, value: 100 }
