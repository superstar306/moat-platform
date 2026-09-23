# 0003: Thin backend, desktop client does the heavy lifting locally

Status: accepted

## Context
The v1 prototype ran in the browser. Fixing code needs local clones of repositories, which a web app cannot provide.

## Decision
The client is a desktop application that clones and edits repositories locally. The backend stays an API for what must be
central: identity, budgets, incident intake, ticket creation, shared learning library and gateway access.

## Consequences
- The backend scales horizontally and needs no repository write access beyond read-only indexing.
- Desktop distribution and auto-update are a separate workstream and not covered by this repository.
