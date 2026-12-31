# Falgus CRM build plan

## File tree
- docs/PRD.md, docs/SPEC.md — supplied requirements
- assets/brand/falgus-logo.png — supplied logo
- apps/web/ — React TypeScript PWA, demo and live API adapters
- apps/api/ — Express, MongoDB transactions, storage and email adapters
- packages/shared/ — models, validation, permissions, domain operations
- tests/ — shared contract and phone flow tests
- compose.yaml, .env.example, README.md

## Phases
- [ ] 1. Foundation: scaffold, shared models/rules, design tokens, authentication, shell
- [ ] 2. Demo core: IndexedDB, farmers, orders, review, token and gate
- [ ] 3. Demo money: payments, reversals, pickup, invoice and simulated email
- [ ] 4. Demo administration: settings, pricing, team, reports, exports, activity
- [ ] 5. Polish: PWA, responsive layouts, Hindi, camera, offline and accessibility
- [ ] 6. Live API: sessions, MongoDB transactions, storage, email, bootstrap and seeds
- [ ] 7. Verification: adapter contracts, phone flow, production builds, README

Each phase: run typecheck and relevant tests, fix failures, then commit.
No migration or deployment. No demo imports in live production bundles.

## Evidence and limitations
- Initial workspace contained the supplied specification and logo only.
- docs/DESIGN.md is absent; use the visual tokens in SPEC.md.
- Docker is not available on PATH at initial inspection.
