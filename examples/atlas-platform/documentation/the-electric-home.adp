id: 30v677h68rfp3sharbbcz3lui
name: "The electric home"
kind: adp/knowledge-socio-technical-configuration@0.0.1
rings:
  - { id: 03cs8u0n7lvu9qg3abqup7p56, name: Infrastructure }
  - { id: a8t063q8hel6hoziql7h9yqjk, name: Aspects }
  - { id: ank84fugedf1qaht502gwth5b, name: "Rules and regulations" }
  - { id: 8xi4yo3jtyq0qyfsy1b79jc3p, name: "Cultural and ethical norms and meanings" }
  - { id: 0blseb383ylgxanmrb3adk6rb, name: "Changes in the wider world" }
segments:
  - { id: 5zccy6ryrfzkgl2whz8bi58wz, name: Artifact, ring: a8t063q8hel6hoziql7h9yqjk }
  - { id: 336ywkwrrk3w6qbcutw9stgj4, name: Finance, ring: a8t063q8hel6hoziql7h9yqjk }
  - { id: 3dami5fapicdduadygc90xaq1, name: Distribution, ring: a8t063q8hel6hoziql7h9yqjk }
  - { id: er09dfdvskk6qetwo7o00dkay, name: Maintenance, ring: a8t063q8hel6hoziql7h9yqjk }
  - { id: banh5qkx3zmaoa5y69ubb2amg, name: "User practices", ring: a8t063q8hel6hoziql7h9yqjk }
  - { id: 6a683xvngv9lb9noqrq1s0q8a, name: Disposal, ring: a8t063q8hel6hoziql7h9yqjk }
  - { id: d773xtylh8whxy8utfmipz7es, name: Supply, ring: a8t063q8hel6hoziql7h9yqjk }
  - { id: bj505gae1mbrf14jhyltyz1q3, name: Production, ring: a8t063q8hel6hoziql7h9yqjk }
topics:
  - { id: bx84dbfh7c6wq63aal2femvym, name: "Rooftop solar", color: yellow, note: "Panels on the roof that feed the house and the street." }
  - { id: 65eg80tn8tvv5iipqrhjbf5zp, name: "Home battery", color: green, note: "Stores power from the roof or from cheap hours." }
  - { id: 9iljv1mz03geonnjzxlmhu02b, name: "Car charging at home", color: blue, note: "A charge point at the door, and a car that could also give power back." }
  - { id: 1nshszsjcp9ghz32aobgr8x8p, name: "Heat pump", color: red, note: "Heats the house with electricity instead of gas." }
  - { id: 8s4jbnkkggaz3p1b8tnx69d9t, name: "Induction cooking", color: orange, note: "The hob that replaces the gas flame." }
  - { id: 1coof7zbe6e8gs57oo52i3aaw, name: "Smart meter", color: purple, note: "Measures use and feed-in per quarter of an hour." }
elements:
  - { id: dplxmhepeoh69crn3vqretv4z, name: "Room on the street cable", in: 03cs8u0n7lvu9qg3abqup7p56, state: strained, topics: [bx84dbfh7c6wq63aal2femvym, 65eg80tn8tvv5iipqrhjbf5zp, 9iljv1mz03geonnjzxlmhu02b, 1nshszsjcp9ghz32aobgr8x8p, 8s4jbnkkggaz3p1b8tnx69d9t], note: "One cable carries what the roof feeds in at noon and what the pump, the car and the hob draw at six." }
  - { id: aja8pxvsslwt94p6pr1elzm7z, name: "Connection and fuse box of the house", in: 03cs8u0n7lvu9qg3abqup7p56, state: strained, topics: [bx84dbfh7c6wq63aal2femvym, 9iljv1mz03geonnjzxlmhu02b, 1nshszsjcp9ghz32aobgr8x8p, 8s4jbnkkggaz3p1b8tnx69d9t], note: "Older houses have a connection that is too small for a pump, a charge point and a hob at once." }
  - { id: axwke4b4jqp7gkr8tv0wdejzk, name: "One device that decides what runs when", in: 5zccy6ryrfzkgl2whz8bi58wz, state: needed, topics: [bx84dbfh7c6wq63aal2femvym, 65eg80tn8tvv5iipqrhjbf5zp, 9iljv1mz03geonnjzxlmhu02b, 1nshszsjcp9ghz32aobgr8x8p, 1coof7zbe6e8gs57oo52i3aaw], note: "An energy manager for the whole home. Without it every device optimizes for itself." }
  - { id: 5nphas7y36dpdt98whfbdpja3, name: Inverter, in: 5zccy6ryrfzkgl2whz8bi58wz, state: present, topics: [bx84dbfh7c6wq63aal2femvym, 65eg80tn8tvv5iipqrhjbf5zp], note: "Turns the direct current of panels and battery into the current of the house." }
  - { id: 7klac7qozihyy314vljc5zbu5, name: "A well insulated house", in: 03cs8u0n7lvu9qg3abqup7p56, state: needed, topics: [1nshszsjcp9ghz32aobgr8x8p], note: "A heat pump heats slowly and at a low temperature, which a drafty house cannot hold." }
  - { id: c2kmw0caeamdlcy3tsiyoja5j, name: "Using power when the sun shines", in: banh5qkx3zmaoa5y69ubb2amg, state: needed, topics: [bx84dbfh7c6wq63aal2femvym, 65eg80tn8tvv5iipqrhjbf5zp, 9iljv1mz03geonnjzxlmhu02b, 1nshszsjcp9ghz32aobgr8x8p], note: "Washing, charging and heating move to the hours with plenty of power." }
  - { id: cmjda4n4wj9qo4kgzr7ubzd5j, name: "Looking at your own use", in: banh5qkx3zmaoa5y69ubb2amg, state: present, topics: [1coof7zbe6e8gs57oo52i3aaw, bx84dbfh7c6wq63aal2femvym, 65eg80tn8tvv5iipqrhjbf5zp], note: "People who see their use per hour start to steer it." }
  - { id: 1q3qgkchfr5wtwllcfv4rqxmf, name: "Cooking by feel on a flame", in: banh5qkx3zmaoa5y69ubb2amg, state: strained, topics: [8s4jbnkkggaz3p1b8tnx69d9t], note: "A habit of a lifetime, and pans that do not work on induction." }
  - { id: 0w9yg4yzuktmu1tmvii4esyj0, name: "Heating evenly, not in bursts", in: banh5qkx3zmaoa5y69ubb2amg, state: needed, topics: [1nshszsjcp9ghz32aobgr8x8p], note: "Turning the thermostat up for an hour no longer works." }
  - { id: e6b0dm6c0ocx3wvgrrihpz9jc, name: "Parking at your own door", in: 03cs8u0n7lvu9qg3abqup7p56, state: strained, topics: [9iljv1mz03geonnjzxlmhu02b], note: "Who parks in the street has no place for a charge point of their own." }
  - { id: 8733hvl815wu3rnb5el4grmb7, name: "A roof of your own", in: 03cs8u0n7lvu9qg3abqup7p56, state: strained, topics: [bx84dbfh7c6wq63aal2femvym], note: "An apartment has a shared roof, or none that faces the sun." }
  - { id: cgt89j6t3c9t98vsfw7nfatr8, name: "Enough installers and electricians", in: er09dfdvskk6qetwo7o00dkay, state: strained, topics: [bx84dbfh7c6wq63aal2femvym, 65eg80tn8tvv5iipqrhjbf5zp, 9iljv1mz03geonnjzxlmhu02b, 1nshszsjcp9ghz32aobgr8x8p, 8s4jbnkkggaz3p1b8tnx69d9t], note: "The same trades fit all five. A wait for one is a wait for all." }
  - { id: 7fzupyw8ov0dkhj8pm3whbfja, name: "Prices that change per hour", in: 336ywkwrrk3w6qbcutw9stgj4, state: present, topics: [65eg80tn8tvv5iipqrhjbf5zp, 9iljv1mz03geonnjzxlmhu02b, 1nshszsjcp9ghz32aobgr8x8p, 1coof7zbe6e8gs57oo52i3aaw, bx84dbfh7c6wq63aal2femvym], note: "They reward shifting use, and they are what a battery earns its money with." }
  - { id: 8oarqu8i0z9otis2ww25aowpo, name: "Grants and cheap loans", in: 336ywkwrrk3w6qbcutw9stgj4, state: present, topics: [bx84dbfh7c6wq63aal2femvym, 65eg80tn8tvv5iipqrhjbf5zp, 1nshszsjcp9ghz32aobgr8x8p], note: "Money that lowers the first cost, and that ends when a budget is spent." }
  - { id: e5t309ohec4tgy1aqd0wsy04e, name: "What you get for power you feed in", in: ank84fugedf1qaht502gwth5b, state: strained, topics: [bx84dbfh7c6wq63aal2femvym, 65eg80tn8tvv5iipqrhjbf5zp, 1coof7zbe6e8gs57oo52i3aaw], note: "As the pay for feeding in drops, storing and using your own power becomes the point." }
  - { id: 6nv82v6b6w0eejxr1z933atkz, name: "New houses without a gas connection", in: ank84fugedf1qaht502gwth5b, state: present, topics: [1nshszsjcp9ghz32aobgr8x8p, 8s4jbnkkggaz3p1b8tnx69d9t], note: "The rule that takes the flame and the boiler out together." }
  - { id: 70zosc00itc9wvdrwr8qmi20x, name: "A shared language between devices", in: ank84fugedf1qaht502gwth5b, state: needed, topics: [65eg80tn8tvv5iipqrhjbf5zp, 9iljv1mz03geonnjzxlmhu02b, 1nshszsjcp9ghz32aobgr8x8p, 1coof7zbe6e8gs57oo52i3aaw], note: "Standards that let devices of different makers follow one signal." }
  - { id: 5psgflvasdy2ksa8217x3qbk6, name: "Rules on who may read the meter", in: ank84fugedf1qaht502gwth5b, state: present, topics: [1coof7zbe6e8gs57oo52i3aaw, 9iljv1mz03geonnjzxlmhu02b], note: "Readings per quarter of an hour say when someone is at home." }
  - { id: daysr3igjcf4kobr4s66ftwm4, name: "The owner pays, the tenant saves", in: 336ywkwrrk3w6qbcutw9stgj4, state: strained, topics: [bx84dbfh7c6wq63aal2femvym, 1nshszsjcp9ghz32aobgr8x8p, 8s4jbnkkggaz3p1b8tnx69d9t, 65eg80tn8tvv5iipqrhjbf5zp], note: "A landlord has little reason to invest in a lower bill for someone else." }
  - { id: 7xhkklojb5qhj69cfji685nhn, name: "Letting someone else switch my devices", in: 8xi4yo3jtyq0qyfsy1b79jc3p, state: strained, topics: [1coof7zbe6e8gs57oo52i3aaw, 9iljv1mz03geonnjzxlmhu02b, 1nshszsjcp9ghz32aobgr8x8p, 65eg80tn8tvv5iipqrhjbf5zp], note: "Steering from outside only works when people trust who steers." }
  - { id: 1dvh3icept9h6i47yqdzjtgid, name: "Who can afford to take part", in: 8xi4yo3jtyq0qyfsy1b79jc3p, state: strained, topics: [bx84dbfh7c6wq63aal2femvym, 65eg80tn8tvv5iipqrhjbf5zp, 9iljv1mz03geonnjzxlmhu02b, 1nshszsjcp9ghz32aobgr8x8p], note: "Those with money and a house of their own gain most, and the costs of the grid are shared by all." }
  - { id: clq8k4b59indblvlbmlh7f4u4, name: "Noise at the neighbours", in: 8xi4yo3jtyq0qyfsy1b79jc3p, state: strained, topics: [1nshszsjcp9ghz32aobgr8x8p], note: "The outdoor unit hums at night, under someone else’s window." }
  - { id: 9bcpwa6h87lbc1qrnuourxkj6, name: "Taking back panels and batteries", in: 6a683xvngv9lb9noqrq1s0q8a, state: needed, topics: [bx84dbfh7c6wq63aal2femvym, 65eg80tn8tvv5iipqrhjbf5zp, 9iljv1mz03geonnjzxlmhu02b], note: "The first panels and batteries reach their end, and few places take them apart." }
  - { id: evq1kgesc4985djfv58yoowe3, name: "Made far away, by a few makers", in: bj505gae1mbrf14jhyltyz1q3, state: strained, topics: [bx84dbfh7c6wq63aal2femvym, 65eg80tn8tvv5iipqrhjbf5zp, 9iljv1mz03geonnjzxlmhu02b, 1nshszsjcp9ghz32aobgr8x8p], note: "Most cells, panels and compressors come from one part of the world." }
  - { id: 9f4rxonami6tyj2jbce54i6nu, name: "Devices that are in stock", in: 3dami5fapicdduadygc90xaq1, state: present, topics: [65eg80tn8tvv5iipqrhjbf5zp, 9iljv1mz03geonnjzxlmhu02b, 1nshszsjcp9ghz32aobgr8x8p, 8s4jbnkkggaz3p1b8tnx69d9t], note: "A wait of months for a pump or a charge point stalls the whole plan for a house." }
  - { id: 35wsfm8syuf3vxpxkpk44dtfb, name: "Climate targets", in: 0blseb383ylgxanmrb3adk6rb, state: present, topics: [bx84dbfh7c6wq63aal2femvym, 65eg80tn8tvv5iipqrhjbf5zp, 9iljv1mz03geonnjzxlmhu02b, 1nshszsjcp9ghz32aobgr8x8p, 8s4jbnkkggaz3p1b8tnx69d9t, 1coof7zbe6e8gs57oo52i3aaw], note: "The reason all six are asked of households at the same time." }
  - { id: 64fk9azdfmoj8vi318z6a1x9x, name: "Price and supply of gas", in: d773xtylh8whxy8utfmipz7es, state: strained, topics: [1nshszsjcp9ghz32aobgr8x8p, 8s4jbnkkggaz3p1b8tnx69d9t], note: "A high gas price speeds both up, a low one slows them down." }
  - { id: 2why6xszk19g4v9z7pc97pnxl, name: "Scarce metals", in: d773xtylh8whxy8utfmipz7es, state: strained, topics: [65eg80tn8tvv5iipqrhjbf5zp, 9iljv1mz03geonnjzxlmhu02b, bx84dbfh7c6wq63aal2femvym], note: "Lithium, copper and silver are wanted by all three." }
  - { id: 5gglw0mifpoq185i3rzzns5gd, name: "Shortage of houses", in: 0blseb383ylgxanmrb3adk6rb, state: strained, topics: [bx84dbfh7c6wq63aal2femvym, 1nshszsjcp9ghz32aobgr8x8p], note: "Tenants cannot choose another house, so they cannot choose a better one." }
alike:
  - { id: erwbabbfnkfqmar3ld0l1orxf, a: e6b0dm6c0ocx3wvgrrihpz9jc, b: 8733hvl815wu3rnb5el4grmb7, why: "Both say that the technology needs space that the household controls. A battery and the outdoor unit of a heat pump need that too." }
  - { id: 4r2d7750oputzr6foys7jder3, a: 1q3qgkchfr5wtwllcfv4rqxmf, b: 0w9yg4yzuktmu1tmvii4esyj0, why: "Both ask people to unlearn something that gas made easy: heat that is there at once." }
