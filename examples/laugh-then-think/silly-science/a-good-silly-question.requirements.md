<!-- ded: 0.2 designer: etalii/hierarchical-requirement -->
<!-- last: ITEM-0007 REQ-0008 -->
# A good silly question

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

- ITEM-0001 A good silly question
  What a question needs before it is worth a prize like this.
  - ITEM-0002 What you feel
    - ITEM-0003 First
      - REQ-0001 It makes you laugh #laugh category:functional state:accepted
        Not at somebody. At the question.
      - REQ-0002 Nobody asked it before #laugh category:functional state:accepted
  - ITEM-0004 What it leaves behind
    - ITEM-0005 Then
      - REQ-0003 Then it makes you think #think category:functional state:accepted
        A day later you are still telling somebody about it.
      - REQ-0004 Others can check the answer #think category:functional state:accepted
    - ITEM-0006 After that
      - REQ-0005 Anyone can join in #think category:functional state:accepted
        A spade and a pair of cotton underpants will do.
- ITEM-0007 What it never does
  - REQ-0006 It laughs with people, never at them #care category:functional state:accepted
  - REQ-0007 It harms nobody, animals included #care category:functional state:proposed
