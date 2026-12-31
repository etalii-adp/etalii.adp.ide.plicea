<!-- ded: 0.2 designer: etalii/hierarchical-requirement -->
<!-- last: ITEM-0007 REQ-0008 -->
# A ruler for 2027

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

- ITEM-0001 A year you can compare
  What has to hold before two years stand side by side.
  - ITEM-0002 The ruler
    - ITEM-0003 When it changes
      - REQ-0001 Change the ruler, and count the old year again #fair category:functional state:accepted
        Both years are shown by the same ruler, or not side by side.
      - REQ-0002 Say it on page one, not in a footnote #fair category:functional state:accepted
  - ITEM-0004 Who counts
    - ITEM-0005 Those who are gone
      - REQ-0003 Who leaves still counts #people category:functional state:accepted
        Ask them once more, in the month they go.
      - REQ-0004 A trip that never came is late #people category:functional state:accepted
    - ITEM-0006 Those next door
      - REQ-0005 A contractor is one of our people #people category:functional state:accepted
        Every accident counts, whoever pays the wage.
- ITEM-0007 A year you can ask about
  - REQ-0006 The rows below the score come with the report #open category:functional state:accepted
  - REQ-0007 Somebody from outside may unfold it #open category:functional state:proposed
