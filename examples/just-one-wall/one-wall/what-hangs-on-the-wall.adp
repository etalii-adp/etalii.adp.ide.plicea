id: 630mzrmq7vqmcc5xts8p0p4un
name: "What hangs on the wall"
kind: adp/knowledge-cascading-dependency-graph@0.0.1
elements:
  - { id: c91uuc8mdnfo19ih0mzhwerde, name: "The wall", x: 0, y: 300, knockout: 25 }
  - { id: acsh95dpsh3j0a32y8x7hr2e4, name: "The door", x: 330, y: 0, knockout: 25 }
  - { id: 9lmo3458jsrcwd3ufmkanco6e, name: "The window", x: 330, y: 150, knockout: 25 }
  - { id: aa8a2wkdw9hfg22j3d1bohu1t, name: "The couch", x: 330, y: 300, knockout: 25 }
  - { id: 398p2hj39mlm5unti2rpbm0d1, name: "The room size", x: 330, y: 450, knockout: 25 }
  - { id: 9nh5v4fm87wkj1woi9t0pf26a, name: "The beam", x: 330, y: 600, knockout: 25 }
  - { id: ef9bbllmzn7t8rfxga78ieeue, name: "A door that opens", x: 670, y: 0, knockout: 25 }
  - { id: a3np1hlkkgjx8wna2jd14jg4f, name: "Daylight", x: 670, y: 150, knockout: 25 }
  - { id: 5fmpj460fztncxbt6k3qnkfsu, name: "Room to turn", x: 670, y: 300, knockout: 25 }
  - { id: 32m2ih6oq9pj3o7vkftsborc3, name: "16 square metres", x: 670, y: 450, knockout: 25 }
  - { id: b1ec96xd8ce248m2qn2rrcydw, name: "A roof that holds", x: 670, y: 600, knockout: 25 }
  - { id: 6i1qdmx3z7rdv7xgd4hqdki4i, name: "A doctor at work", x: 1010, y: 220, knockout: 50, warning: 99 }
  - { id: c4dzu3iq42sw031ydgs0zgh2u, name: "An open clinic", x: 1340, y: 400, knockout: 99, warning: 100 }
dependencies:
  - { id: 9rchxjle4qtdpb3a2khoio92x, from: c91uuc8mdnfo19ih0mzhwerde, to: acsh95dpsh3j0a32y8x7hr2e4 }
  - { id: 27w8ls71bpp433385ern08b9e, from: c91uuc8mdnfo19ih0mzhwerde, to: 9lmo3458jsrcwd3ufmkanco6e }
  - { id: 5vv8xkhnpx9a1qrrlidaxh3jd, from: c91uuc8mdnfo19ih0mzhwerde, to: aa8a2wkdw9hfg22j3d1bohu1t }
  - { id: akiycau4zwqz2abke6dkle8dz, from: c91uuc8mdnfo19ih0mzhwerde, to: 398p2hj39mlm5unti2rpbm0d1 }
  - { id: athbegypftvfpef3to33rsf9r, from: c91uuc8mdnfo19ih0mzhwerde, to: 9nh5v4fm87wkj1woi9t0pf26a }
  - { id: bs1o1flh2znacr00b8sffujcf, from: acsh95dpsh3j0a32y8x7hr2e4, to: ef9bbllmzn7t8rfxga78ieeue }
  - { id: 321aunpnby6kxjmvw5cw2rp16, from: 9lmo3458jsrcwd3ufmkanco6e, to: a3np1hlkkgjx8wna2jd14jg4f }
  - { id: bd6c9wkfu0es60kue8afg6eqr, from: aa8a2wkdw9hfg22j3d1bohu1t, to: 5fmpj460fztncxbt6k3qnkfsu }
  - { id: 0jo6nw8bttn4l7bdu1l3rv9jc, from: 398p2hj39mlm5unti2rpbm0d1, to: 32m2ih6oq9pj3o7vkftsborc3 }
  - { id: bznuuudxmp11l2077fw67eid4, from: 9nh5v4fm87wkj1woi9t0pf26a, to: b1ec96xd8ce248m2qn2rrcydw }
  - { id: biz4o97rshi8l0wp77bhq5qfh, from: ef9bbllmzn7t8rfxga78ieeue, to: 6i1qdmx3z7rdv7xgd4hqdki4i }
  - { id: agjjfkuez1v73hgqayvs7mz3z, from: a3np1hlkkgjx8wna2jd14jg4f, to: 6i1qdmx3z7rdv7xgd4hqdki4i }
  - { id: 0qgexxbeuj2g1farjje6wb4bn, from: 5fmpj460fztncxbt6k3qnkfsu, to: 6i1qdmx3z7rdv7xgd4hqdki4i }
  - { id: 2iuwplp9l1zlyfxps8sjjsypu, from: 32m2ih6oq9pj3o7vkftsborc3, to: 6i1qdmx3z7rdv7xgd4hqdki4i }
  - { id: 0comq8uzkpe3bg2trpnj94q5n, from: 6i1qdmx3z7rdv7xgd4hqdki4i, to: c4dzu3iq42sw031ydgs0zgh2u }
  - { id: ag33ah03uqm1og80dhmyshpoq, from: b1ec96xd8ce248m2qn2rrcydw, to: c4dzu3iq42sw031ydgs0zgh2u }
