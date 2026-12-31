id: ag9qb49dpure9m8ilsnhgabmw
name: "Backend interactions"
kind: adp/code-dotnet-project-structure@0.0.1
elements:
  - { id: a0dkokfgdbvaj4jc8tdmp8pjd, x: 20, y: 180, is: type, type: Wheels.Backend.WheelsRest, form: class, file: WheelsRest.cs, width: 200, height: 77 }
  - { id: 7e2n01dyocl1tpnhkbicflct5, x: 20, y: 560, is: type, type: Wheels.Backend.WheelsGrpc, form: class, file: WheelsGrpc.cs, width: 200, height: 111 }
  - { id: 92b2ef0dbffcdsmu0wekm0jo3, x: 400, y: 180, is: type, type: Wheels.Backend.BookingDesk, form: class, file: BookingDesk.cs, width: 200, height: 94 }
  - { id: 5l8ghsw7oylhw9lflq7ggvssi, x: 400, y: 820, is: type, type: Wheels.Backend.LockKeeper, form: class, file: LockKeeper.cs, width: 200, height: 77 }
  - { id: d43a7pbawd0ekt3icadcgpgrj, x: 400, y: 500, is: type, type: Wheels.Backend.ReturnReminder, form: class, file: ReturnReminder.cs, width: 200, height: 77 }
  - { id: 23naatd6n133icdchmwrghj53, x: 840, y: 90, is: type, type: Wheels.Backend.IBikeStore, form: interface, file: IBikeStore.cs, width: 200, height: 128 }
  - { id: 6bryr51znn2mtiqgizlsvafoy, x: 840, y: 430, is: type, type: Wheels.Backend.IPricing, form: interface, file: IPricing.cs, width: 200, height: 77 }
  - { id: aq5hfw2kks25zsn2cqrxy6wav, x: 840, y: 690, is: type, type: Wheels.Backend.INotifier, form: interface, file: INotifier.cs, width: 200, height: 77 }
  - { id: 348vvjj4ulezga8njobfbph0a, x: 840, y: 950, is: type, type: Wheels.Backend.IBikeLock, form: interface, file: IBikeLock.cs, width: 200, height: 77 }
  - { id: 337lt8o4g9umfn5q1ssy3ihmh, x: 1260, y: 0, is: type, type: Wheels.Backend.MemoryBikeStore, form: class, file: MemoryBikeStore.cs, width: 200, height: 128 }
  - { id: cci5acmzl0mnpvoaprvt7iao4, x: 1260, y: 195, is: type, type: Wheels.Backend.SqliteBikeStore, form: class, file: SqliteBikeStore.cs, width: 200, height: 128 }
  - { id: dproso6ekjv7cuupabvtqw1nk, x: 1260, y: 390, is: type, type: Wheels.Backend.PricePerHour, form: class, file: PricePerHour.cs, width: 200, height: 77 }
  - { id: 0pv7xbklvmfyn3zsnu4xbzomf, x: 1260, y: 510, is: type, type: Wheels.Backend.FreeForNeighbours, form: class, file: FreeForNeighbours.cs, width: 200, height: 77 }
  - { id: 9x3ks2a65w88j8bb8ca8sv82r, x: 1260, y: 650, is: type, type: Wheels.Backend.LogNotifier, form: class, file: LogNotifier.cs, width: 200, height: 77 }
  - { id: 3mwi1d7lz48tqpodyzf99vmre, x: 1260, y: 770, is: type, type: Wheels.Backend.MailNotifier, form: class, file: MailNotifier.cs, width: 200, height: 77 }
  - { id: dw0tvzfn7x6eq7g44ewr2wc34, x: 1260, y: 910, is: type, type: Wheels.Backend.SimulatedLock, form: class, file: SimulatedLock.cs, width: 200, height: 77 }
  - { id: 8c5m5mk2uen6kjh092dy5mizf, x: 1260, y: 1030, is: type, type: Wheels.Backend.RadioLock, form: class, file: RadioLock.cs, width: 200, height: 77 }
  - { id: 3h60csivoykcl4yrfdi0fo1ou, x: -240, y: 190, is: figure, figure: uml/actor, label: Browser, width: 80, height: 110 }
  - { id: 6ibb9dex132tb5gt8n4pa30vz, x: -240, y: 570, is: figure, figure: uml/actor, label: "Bike lock", width: 80, height: 110 }
relations:
  - { id: 3pgn4wk0f2bx042b0gh4l5ni0, from: 3h60csivoykcl4yrfdi0fo1ou, to: a0dkokfgdbvaj4jc8tdmp8pjd, label: REST }
  - { id: 2v7ym2ofp8q0th8lhetgnc4rb, from: 6ibb9dex132tb5gt8n4pa30vz, to: 7e2n01dyocl1tpnhkbicflct5, label: gRPC }
  - { id: cxgcjyz3no1aryzu0evwdxqtm, from: a0dkokfgdbvaj4jc8tdmp8pjd, to: 92b2ef0dbffcdsmu0wekm0jo3, label: asks }
  - { id: 0zuowdmbxwo2onpj2mw82xhge, from: 7e2n01dyocl1tpnhkbicflct5, to: 92b2ef0dbffcdsmu0wekm0jo3, label: asks }
  - { id: bwuhz7flbsmo3fuym9b1p4kk7, from: 7e2n01dyocl1tpnhkbicflct5, to: 5l8ghsw7oylhw9lflq7ggvssi, label: asks }
  - { id: 7dq4ezx95eoc50xk4r1mm3f0n, from: 92b2ef0dbffcdsmu0wekm0jo3, to: 23naatd6n133icdchmwrghj53, label: "keeps in" }
  - { id: 6y8c14zy4e72exlqaxpjctemg, from: 92b2ef0dbffcdsmu0wekm0jo3, to: 6bryr51znn2mtiqgizlsvafoy, label: asks }
  - { id: 5rmto6jsi4ycc98tunho6dbtf, from: 92b2ef0dbffcdsmu0wekm0jo3, to: aq5hfw2kks25zsn2cqrxy6wav, label: tells }
  - { id: a7n2hwh2b88a9fl2q7u7tpi9q, from: 5l8ghsw7oylhw9lflq7ggvssi, to: 23naatd6n133icdchmwrghj53, label: "looks in" }
  - { id: 403neowwr1fr8uofzfs8hvp6x, from: 5l8ghsw7oylhw9lflq7ggvssi, to: 348vvjj4ulezga8njobfbph0a, label: opens }
  - { id: 9cucexc888gw4tjemw645l3pd, from: d43a7pbawd0ekt3icadcgpgrj, to: 23naatd6n133icdchmwrghj53, label: "looks in" }
  - { id: bgwz472kw6fjfvgn8ul88hn8p, from: d43a7pbawd0ekt3icadcgpgrj, to: aq5hfw2kks25zsn2cqrxy6wav, label: tells }
  - { id: ba67lp0114tldlykfh4s6r7ai, from: 337lt8o4g9umfn5q1ssy3ihmh, to: 23naatd6n133icdchmwrghj53 }
  - { id: awpqfonqh97xn0vtk8tfo33e4, from: cci5acmzl0mnpvoaprvt7iao4, to: 23naatd6n133icdchmwrghj53 }
  - { id: c68x8kv0yehrxove0tdh2uut1, from: dproso6ekjv7cuupabvtqw1nk, to: 6bryr51znn2mtiqgizlsvafoy }
  - { id: cjd583lcjm8b97zu043q852g6, from: 0pv7xbklvmfyn3zsnu4xbzomf, to: 6bryr51znn2mtiqgizlsvafoy }
  - { id: ez1q1rsjrqblhdx3h59oicafk, from: 9x3ks2a65w88j8bb8ca8sv82r, to: aq5hfw2kks25zsn2cqrxy6wav }
  - { id: 2oufteni2jhgsmexz93lqj5ni, from: 3mwi1d7lz48tqpodyzf99vmre, to: aq5hfw2kks25zsn2cqrxy6wav }
  - { id: 72wkehbhg6abo8rhe38o3x89w, from: dw0tvzfn7x6eq7g44ewr2wc34, to: 348vvjj4ulezga8njobfbph0a }
  - { id: 30qh0ommzjzpej5aphebrfrtd, from: 8c5m5mk2uen6kjh092dy5mizf, to: 348vvjj4ulezga8njobfbph0a }
