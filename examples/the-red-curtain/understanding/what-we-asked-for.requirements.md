<!-- ded: 0.2 designer: etalii/hierarchical-requirement -->
<!-- last: ITEM-0003 REQ-0006 -->
# What we asked for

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

- ITEM-0001 The visitor
  Who holds the ticket.
  - REQ-0001 A ticket comes back with its code alone #FR-001 category:functional state:accepted
    No account, no reason, no form.
  - REQ-0002 A ticket is accepted until a day before the show #FR-002 category:functional state:accepted
    Until midnight, before the day of the show.
- ITEM-0002 The money
  What goes back, and how often.
  - REQ-0003 The visitor gets back the price that was paid #FR-003 category:functional state:accepted
    To the account that paid it.
  - REQ-0004 A ticket is paid back once #FR-004 category:functional state:accepted
    Once is once.
- ITEM-0003 The seat
  Who may sit there next.
  - REQ-0005 The seat is free again at once #FR-005 category:functional state:accepted
    In the same step as the ticket.
  - REQ-0006 The first one waiting hears about it #FR-006 category:functional state:accepted
    And nobody else does.

## Assessments

- [x] Question REQ-0002: What is a day? The specification does not say, and the plan made it 24 hours.
- [ ] Question REQ-0004: What if the bank never answers at all?
