# 002 Linked repositories for reuse

## Context

Three projects need the same sign-in pages, audit trail and component library. Copying them makes the copies drift apart, and git submodules tie the layout of one repository to another.

## Decision

A reusable feature lives in its own repository and is linked into a project. The Explorer continues the hierarchy from the other location, and the link names the branch or tag to follow. The link is recorded in the parent item's `.adp` file.

## Consequences

- Items from a linked repository are read-only in the project that links them.
- Production releases expect every link to follow a tag. The Release readiness procedure checks this.
- A newer tag shows up as a note in Problems, so an upgrade is a decision and never a surprise.
