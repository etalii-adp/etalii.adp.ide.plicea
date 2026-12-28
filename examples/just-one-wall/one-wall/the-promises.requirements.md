<!-- ded: 0.2 designer: etalii/hierarchical-requirement -->
<!-- last: ITEM-0003 REQ-0008 -->
# The promises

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

- ITEM-0001 Waiting room
  Where people wait, and turn, and find a seat.
  - REQ-0001 Sixteen people can sit #patients category:functional state:accepted
    Today there are twelve chairs.
  - REQ-0002 A wheelchair can turn between the rows #patients category:functional state:accepted
    A circle of 1.525 m stays free.
- ITEM-0002 Consulting room
  Where a doctor looks at one person at a time.
  - REQ-0003 At least 16 square metres #doctor category:functional state:accepted
    Smaller, and the couch or the desk has to go.
  - REQ-0004 A wheelchair can turn beside the couch #patients category:functional state:accepted
    A circle of 1.525 m stays free.
  - REQ-0005 A window of 2 square metres #doctor category:functional state:accepted
    Daylight to look at a skin by.
  - REQ-0006 The door is wide enough, and opens #patients category:functional state:accepted
    At least 0.815 m clear.
- ITEM-0003 Building
  What holds, and what hangs.
  - REQ-0007 The roof is carried #engineer category:technical state:accepted
    A beam over the waiting room, from wall to wall.
  - REQ-0008 Nothing hangs lower than 2.40 m #engineer category:technical state:accepted
    So that nobody hits their head.

## Assessments
