language: typescript
read: 2026-12-27
files: 13
types:
  - { name: Program, label: Program, form: program, file: src/main.ts, line: 1, takes: [ { name: boxOffice, type: src.box_office.BoxOffice, by: made, line: 25 } ] }
  - { name: src.ticket_store.MemoryTicketStore, label: MemoryTicketStore, form: class, file: src/ticket-store.ts, line: 7, takes: [ { name: tickets, type: src.ticket.Ticket, by: constructor, many: true, value: true, line: 10 } ] }
  - { name: src.ticket_store.TicketStore, label: TicketStore, form: interface, file: src/ticket-store.ts, line: 3 }
  - { name: src.practice_bank.PracticeBank, label: PracticeBank, form: class, file: src/practice-bank.ts, line: 4 }
  - { name: src.bank.Bank, label: Bank, form: interface, file: src/bank.ts, line: 8 }
  - { name: src.seats.Seats, label: Seats, form: class, file: src/seats.ts, line: 4 }
  - { name: src.post.ConsolePost, label: ConsolePost, form: class, file: src/post.ts, line: 5 }
  - { name: src.post.Post, label: Post, form: interface, file: src/post.ts, line: 1 }
  - { name: src.waiting_list.WaitingList, label: WaitingList, form: class, file: src/waiting-list.ts, line: 5, takes: [ { name: waiting, type: string, by: constructor, many: true, value: true, line: 9 }, { name: post, type: src.post.Post, by: constructor, line: 9 } ] }
  - { name: src.box_office.BoxOffice, label: BoxOffice, form: class, file: src/box-office.ts, line: 9, takes: [ { name: tickets, type: src.ticket_store.TicketStore, by: constructor, line: 15 }, { name: bank, type: src.bank.Bank, by: constructor, line: 15 }, { name: seats, type: src.seats.Seats, by: constructor, line: 15 }, { name: waiting, type: src.waiting_list.WaitingList, by: constructor, line: 15 } ] }
  - { name: src.web_bank.WebBank, label: WebBank, form: class, file: src/web-bank.ts, line: 4, takes: [ { name: address, type: string, by: constructor, value: true, line: 7 } ] }
  - { name: src.retrying_bank.RetryingBank, label: RetryingBank, form: class, file: src/retrying-bank.ts, line: 4, takes: [ { name: bank, type: src.bank.Bank, by: constructor, line: 7 } ] }
registrations:
  - { service: src.ticket_store.TicketStore, type: src.ticket_store.MemoryTicketStore, life: singleton, how: made, file: src/composition.ts, line: 26, code: new MemoryTicketStore(TICKETS) }
  - { service: src.bank.Bank, type: src.practice_bank.PracticeBank, life: singleton, how: made, file: src/composition.ts, line: 15, code: new PracticeBank(), when: [ { switch: process.env.BANK, values: [ practice ] } ] }
  - { service: src.seats.Seats, type: src.seats.Seats, life: singleton, how: made, file: src/composition.ts, line: 28, code: new Seats() }
  - { service: src.post.Post, type: src.post.ConsolePost, life: singleton, how: made, file: src/composition.ts, line: 29, code: new ConsolePost() }
  - { service: src.waiting_list.WaitingList, type: src.waiting_list.WaitingList, life: singleton, how: made, file: src/composition.ts, line: 29, code: "new WaitingList(WAITING, new ConsolePost())", gives: { post: { type: src.post.ConsolePost } } }
  - { service: src.box_office.BoxOffice, type: src.box_office.BoxOffice, life: singleton, how: made, file: src/composition.ts, line: 25, code: "new BoxOffice( new MemoryTicketStore(TICKETS), openBank(process.env.BANK ?? 'practice'), new Seats(), new WaitingList(WAITING, new ConsolePost()), )", gives: { tickets: { type: src.ticket_store.MemoryTicketStore }, bank: { ways: [ { type: src.practice_bank.PracticeBank, when: [ { switch: process.env.BANK, values: [ practice ] } ] }, { type: src.retrying_bank.RetryingBank, when: [ { switch: process.env.BANK, values: [ real ] } ] } ] }, seats: { type: src.seats.Seats }, waiting: { type: src.waiting_list.WaitingList } } }
  - { service: src.bank.Bank, type: src.web_bank.WebBank, life: singleton, how: made, file: src/composition.ts, line: 17, code: new WebBank(process.env.BANK_ADDRESS ?? 'https://bank.example.org'), when: [ { switch: process.env.BANK, values: [ real ] } ] }
  - { service: src.bank.Bank, type: src.retrying_bank.RetryingBank, life: singleton, how: made, file: src/composition.ts, line: 17, code: new RetryingBank(new WebBank(process.env.BANK_ADDRESS ?? 'https://bank.example.org')), gives: { bank: { type: src.web_bank.WebBank } }, when: [ { switch: process.env.BANK, values: [ real ] } ] }
roots:
  - { type: Program, note: Makes its objects itself }
switches:
  - { switch: process.env.BANK, label: Bank, code: process.env.BANK, file: src/composition.ts, line: 13, values: [ { value: practice, label: practice }, { value: real, label: real } ] }
notes: []
places: []
