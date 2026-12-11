# SPORTS DYNASTY — online foundation
Existing root ClubEmpire remains a separate offline game, not an authoritative client. New online code lives here. Never import localStorage balances or legacy simulation outcomes into multiplayer.

## Stage 1
Expo native client -> HTTPS REST -> Express/TypeScript -> private PostgreSQL schema dynasty. Opaque random sessions stored only as hashes, scrypt credentials, API-level authorization, transactional onboarding and ledger. Use private DB network and dedicated production credentials; no database credentials in Expo. SQL migration is applied under advisory lock. Initial virtual capital 1,000,000 units; operating income 5 and expense 2 per minute are provisional balancing values. Cash can go negative (operating deficit); debt is separate, no credit mechanic yet. Gold starts at zero. Finance settlement is lazy at authenticated dashboard access, world list estimates balances without writing. No background processing required for constant rates. Future rate changes MUST lock and settle old rates first; discrete events require idempotency keys and jobs.

## Future stages
2: categorized rates, financial history charts, scheduled jobs and reconciliation.
3: port existing football mechanics to server with seeded deterministic simulation, server-owned clubs, athletes, attributes, contracts, facilities, transfers and match records. Transactionally lock both companies in ID order and athlete; escrow or recheck buyer balance; unique idempotency keys.
4: basketball, esports, boxing, distinct attribute and match engines.
5: seasons, entries, matches, events, rankings, WebSocket authenticated subscriptions, Redis fan-out, friends, messages, notifications and moderation.
6: sponsors, employees, holding progression, missions, purchases, achievements, audit-logged role-based admin; validated store receipts and cosmetic-only rewards. Storage and uploads, email verification, account deletion.
7: concurrency/load tests, abuse review, backups/restore drills, device builds and store review.

## Local
From repo root: docker compose -f online/docker-compose.yml up -d
In online/api: npm install; export DATABASE_URL=postgresql://dynasty:dynasty@localhost:5432/dynasty; npm run typecheck; npm test; npm start.
In online/mobile: npm install; set EXPO_PUBLIC_API_URL to your API URL (physical device needs LAN IP or HTTPS deployed host); npm start.
Render Blueprint: connect branch, use root render.yaml, supply a dedicated persistent PostgreSQL DATABASE_URL. No paid database is created by this file. Free web service may sleep; lazy settlement still works. Do not use an expiring free DB for production. Enable SMTP_URL and MAIL_FROM manually for password reset. Do not commit secrets. Start with staging DB; never reuse unrelated SwipeUp databases. Rotate DB credentials, configure backups, restrict network access, and configure email verification before public registration.

## Acceptance
CI tests pure accrual and real PostgreSQL concurrent settlement. Mobile type check/export; manual Android/iOS sign-up, sign-in, restart persistence, second device, and reset with SMTP remain release gates. No claim of deployed service or functional future sport branches. Render hosts API, EAS produces mobile binaries independently.
