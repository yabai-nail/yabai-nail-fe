# Web admin booking modal verification

Scope: create mode, W1-W11 from the coordinator's SPEC; the existing edit/reschedule JSX and submit handler stay intact.

| Item | Delivered | Evidence |
| --- | --- | --- |
| W1 | Wide modal, two desktop columns, one column below md, sticky summary and create button | Desktop and mobile screenshots; local Playwright checks overflow and reachable create button |
| W2 | Existing customer picker reused without changes | Manager full-phone lookup and masked-phone browser regression passes |
| W3 | Native radio cards with price/duration and category groups; existing branch/service/skill filter retained | Component card assertions; local browser renders the actual catalogue |
| W4 | Existing add-on selection preserved; summary now includes selected item names and prices | Component add-on eligibility, duration and estimated total assertions |
| W5 | Salon-picks default, eligible technicians, HeroUI avatar with initials fallback, native keyboard navigation | Component eligibility and keyboard tests |
| W6 | Staff-authenticated availability, base + add-on ids, includeFull=true, optional staffId, disabled full slots, reload on every selection change, loading/error/retry/empty states | Component tests for each dependency change; actual local availability in browser |
| W7 | Other-time toggle retains AdminTimeField and server validation | Component manual submit + 409 tests; manager browser conflict and booking-window checks |
| W8 | ANY resolves the server-ranked first staff option; manual ANY requires a named technician | Component payload assertions; local counter booking persisted as CONFIRMED with the selected staff |
| W9 | Customer, full service list, staff assignment, date/time/end and quote total; estimated displayed-price sum if quote fails | Quote total, stale-quote isolation and fallback component tests; local old-API estimate screenshot |
| W10 | Note field preserved and submitted | Component manual booking payload test |
| W11 | 16 new keys in vi, ja and en, with Vietnamese diacritics and UTF-8/CRLF | i18n check and diff encoding review |

Tests first: the new modal suite initially had 11 failures and the edit preservation test passed; the explicit admin-auth request test also failed before implementation. The final component suite covers 13 booking scenarios, plus the existing edit-duration regression and the service auth-scope test.

Validation: pnpm lint, pnpm ui:check, pnpm i18n:check and pnpm build pass. Two final pnpm test runs pass 196 files / 1,492 tests each. Local command: pnpm exec playwright test e2e/admin-booking-modal.spec.ts e2e/admin-appointments.spec.ts --grep 'counter booking:|as MANAGER:|salon reschedule past' — 3 passed (9.6s).

Screenshots: docs/screenshots/admin-booking-modal-desktop.png and docs/screenshots/admin-booking-modal-mobile.png. They use synthetic local data. The local stack was isolated to Postgres yabai-e2e-web-pg:5439, API:4101 and web:3101; the API had only CI secrets and no provider credentials. Both processes were stopped and the container was removed after verification.

Open integration check: the provided be-web-stack API predates A1/A2, so this run verifies the quote fallback and counter booking but does not include a Messages booking-card screenshot. The API worker owns that card; the web PR has no deployment dependency because the estimated-total fallback works on the previous API.