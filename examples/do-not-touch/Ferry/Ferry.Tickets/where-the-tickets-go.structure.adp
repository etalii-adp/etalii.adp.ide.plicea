id: 7omggnq2kj2fz07wltqb8nd8g
name: "Where the tickets go"
kind: adp/code-dotnet-project-structure@0.0.1
elements:
  - { id: 6j5fd2wfso0fxit26nghy3jew, x: 0, y: 80, is: type, type: Ferry.Tickets.TicketDesk, form: class, file: TicketDesk.cs, width: 200, height: 77 }
  - { id: 54zytp3yxu0n2st7jpaf575vi, x: 0, y: 460, is: type, type: Ferry.Tickets.RefundDesk, form: class, file: RefundDesk.cs, width: 200, height: 77 }
  - { id: 3gfskheo7tb0kb9trymkk2cq9, x: 460, y: -120, is: type, type: Ferry.Tickets.IFares, form: interface, file: IFares.cs, width: 200, height: 77 }
  - { id: 2a4y217uz8v3jx61mnk5rwq74, x: 900, y: -120, is: type, type: Ferry.Tickets.SummerFares, form: class, file: SummerFares.cs, width: 200, height: 77 }
  - { id: 4uxifqrso6km2ffwsb4raozgd, x: 1320, y: -120, is: type, type: Ferry.Tickets.FareTable, form: class, file: FareTable.cs, width: 200, height: 77 }
  - { id: 7zefio3iei4jk1desmnuqy8y1, x: 460, y: 100, is: type, type: Ferry.Tickets.TicketNumbers, form: class, file: TicketNumbers.cs, width: 200, height: 77 }
  - { id: 59j03xm6sk2b8wxqotg1dsoro, x: 460, y: 320, is: type, type: Ferry.Tickets.ITicketStore, form: interface, file: ITicketStore.cs, width: 200, height: 94 }
  - { id: 3vcevzc2lbus017pvhwabezb8, x: 900, y: 240, is: type, type: Ferry.Tickets.FileTicketStore, form: class, file: FileTicketStore.cs, width: 200, height: 94 }
  - { id: al5ryn8lwxf9lm7shr1io1pie, x: 900, y: 430, is: type, type: Ferry.Tickets.MemoryTicketStore, form: class, file: MemoryTicketStore.cs, width: 200, height: 94 }
  - { id: cx7xe85d7bbw8wl64xzllj5f4, x: 460, y: 560, is: type, type: Ferry.Tickets.Refund, form: record, file: Refund.cs, width: 200, height: 94 }
  - { id: 1c2b6wr3069zukm7ik7smuaaj, x: -420, y: 80, is: figure, figure: uml/actor, label: "Passenger at the quay", width: 80, height: 110 }
  - { id: e150brtc77q54t50tnlml0t7x, x: -440, y: 460, is: figure, figure: uml/component, label: MorningRound, width: 130, height: 70 }
relations:
  - { id: f3g50lc86vm56noy5w892mto7, from: 1c2b6wr3069zukm7ik7smuaaj, to: 6j5fd2wfso0fxit26nghy3jew, label: buys }
  - { id: 8p955i6w9j5c6cww9v57vzyqh, from: e150brtc77q54t50tnlml0t7x, to: 54zytp3yxu0n2st7jpaf575vi, label: "what was cancelled" }
  - { id: e9xxq9bqmypea3wb9gdx54dic, from: 6j5fd2wfso0fxit26nghy3jew, to: 3gfskheo7tb0kb9trymkk2cq9, label: "what it costs" }
  - { id: 8jfkmjijn465bnihiwt982pbe, from: 6j5fd2wfso0fxit26nghy3jew, to: 7zefio3iei4jk1desmnuqy8y1, label: "a number" }
  - { id: bn5df5s652j3nkkwicw5ckkp6, from: 6j5fd2wfso0fxit26nghy3jew, to: 59j03xm6sk2b8wxqotg1dsoro, label: keeps }
  - { id: ewwq7irdrx64ez6nl82s1uxbv, from: 54zytp3yxu0n2st7jpaf575vi, to: 59j03xm6sk2b8wxqotg1dsoro, label: "who had a ticket" }
  - { id: 2ybsq2s9ly8gz1w2nnybmdero, from: 54zytp3yxu0n2st7jpaf575vi, to: cx7xe85d7bbw8wl64xzllj5f4, label: makes }
  - { id: ayi9upm94jo0gfuidf267bd3n, from: 2a4y217uz8v3jx61mnk5rwq74, to: 3gfskheo7tb0kb9trymkk2cq9 }
  - { id: altxwarifo204uibylvvp48s4, from: 2a4y217uz8v3jx61mnk5rwq74, to: 4uxifqrso6km2ffwsb4raozgd, label: asks }
  - { id: 7zpw4ks3d4f4lufxmragpnn3p, from: 3vcevzc2lbus017pvhwabezb8, to: 59j03xm6sk2b8wxqotg1dsoro }
  - { id: 1brde1qtg6cn6jnpojspmgcp3, from: al5ryn8lwxf9lm7shr1io1pie, to: 59j03xm6sk2b8wxqotg1dsoro }
