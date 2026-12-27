<!-- ded: 0.2 designer: etalii/hierarchical-requirement -->
<!-- last: ITEM-0004 REQ-0009 -->
<!-- links: REQ-0001=0jb31v04e204xujio1fnpdz4j REQ-0002=0lwqkxkn7772a976ne0jtg6lq REQ-0003=cmhtp9x9id6emr6d9v1yd2yv9 REQ-0004=2b8bsed7nj6yvr1h4wztffrx2 REQ-0005=cdsswj1jlluqumznafl4dvrks REQ-0006=ap3msybv4lea77k0e0nly02mc REQ-0007=9e1mj1pfm6fod6qzr7l2u5f51 REQ-0008=8feo1o84cm2wbaj2an3x9zixk REQ-0009=ey5vyy1jtzxezsrwc4grff2bu -->
# Requirements document

## How to read this file

This file holds the requirements of one subject, kept by people and agents together. Leave its first two lines as they are.

- Under `Requirements` each bullet is an item (`ITEM-`), a part of the subject, or a requirement (`REQ-`), which states one requirement. An item holds requirements and further items, indented under it. A requirement stands in an item and holds nothing.
- A number is never changed and never used again. Add an entry with `ITEM-NEW` or `REQ-NEW` in place of a number: the designer numbers it.
- Lines indented under a bullet that are not bullets describe it. A description holds no bullets.
- A bullet's first line ends with its tags (`#name`), and a requirement's with one category (`category:name`) and one state (`state:name`) after them. A name has no spaces. A title does not end in a word that starts with `#`, `category:` or `state:`.
- The categories are functional, non-functional and technical, and the states proposed, accepted, rejected and done; others can be added.
- Refer to an entry by its number in square brackets: `[REQ-0001]`.
- Under `Assessments` each bullet is a question, remark, warning or idea about one entry, named by its number: `- [ ] Question REQ-0001: text`. Write `[x]` to resolve one. Lines indented under it are its detail.

```markdown
- ITEM-NEW Checkout #core
  What a customer does between the basket and the receipt.
  - REQ-NEW An order is confirmed by e-mail. #mail category:functional state:proposed
    Sent once the payment of [REQ-0001] succeeds.

- [ ] Question REQ-0001: Which payment methods count?
- [x] Idea ITEM-0001: Offer a guest checkout.
```

## Requirements

- ITEM-0001 Bikes
  What the neighbourhood shares.
  - REQ-0001 See which bikes there are #rest #grpc category:functional state:proposed
    Three bikes to start with, each with its street and its price.
- ITEM-0002 Booking
  Who has a bike, and when.
  - REQ-0002 Never promised to two neighbours #rest #grpc category:functional state:accepted
    Also when a hundred of them ask at the same moment.
  - REQ-0003 Leaves the moment it comes back #rest #grpc category:functional state:accepted
    A booking until noon and one from noon do not overlap.
  - REQ-0004 A day at most #rest #grpc category:functional state:proposed
    So that nobody takes a bike on holiday.
  - REQ-0005 Every started hour is paid #rest #grpc category:functional state:proposed
    Unless the street bought its bikes together. Then it is free.
- ITEM-0003 Lock
  What stands between a bike and somebody else.
  - REQ-0006 Opens only for who booked it #grpc category:functional state:proposed
    The lock on the bike asks. It has a small battery, so the message is small.
  - REQ-0007 Reminded to bring it back #inside category:functional state:proposed
    Once, when the booking ends.
- ITEM-0004 Backend
  What nobody sees, and everybody notices.
  - REQ-0008 Bookings survive a restart #inside category:technical state:proposed
    In a database. On a desk, memory is enough.
  - REQ-0009 Pages work over both #rest #grpc category:technical state:proposed
    One setting chooses the way. The pages do not know.

## Assessments
