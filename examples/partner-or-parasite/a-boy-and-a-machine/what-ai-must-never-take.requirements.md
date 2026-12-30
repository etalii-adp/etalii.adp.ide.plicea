<!-- ded: 0.2 designer: etalii/hierarchical-requirement -->
<!-- last: ITEM-0007 REQ-0008 -->
# What AI must never take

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

- ITEM-0001 The thinking
  Whoever learns does the work that makes it stick.
  - ITEM-0002 At home
    - ITEM-0003 Before the machine
      - REQ-0001 First you think, then you ask #parents category:functional state:accepted
        An attempt of your own comes first, however short.
    - ITEM-0004 After the machine
      - REQ-0002 You can explain it at the kitchen table #parents category:functional state:accepted
        Without a screen, in your own words.
  - ITEM-0005 In class
    - ITEM-0006 Grading
      - REQ-0003 Grade the way there, not the answer #teachers category:functional state:accepted
        Drafts, mistakes and a question out loud count too.
      - REQ-0004 Part of every exam is without a machine #teachers category:functional state:accepted
- ITEM-0007 The fair chance
  What a school owes every child, whoever its parents are.
  - REQ-0005 Every child gets the good tutor, not only who can pay #policy category:functional state:accepted
    One that gives hints and asks back, and is no answer machine.
  - REQ-0006 Every year we measure what children can do without it #policy category:non-functional state:accepted
    So that in ten years somebody knows.
  - REQ-0007 Every teacher learns to work with it, in paid time #policy category:functional state:accepted
  - REQ-0008 Who replaces starters with AI still trains starters #policy category:functional state:proposed
