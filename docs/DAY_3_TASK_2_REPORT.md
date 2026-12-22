# Day 3 Task 2 — Authentication and user profile

Task 1 readiness was confirmed in the existing verification report. This work uses the existing Twiggy Genie storefront, FastAPI authentication and profile contract, and local Ollama and MCP paths.

## Completed

- Added direct sign-in and registration pages. The existing account dialog shares the enhanced forms. Registration opens profile onboarding. Sign-out is available from profile settings.
- Added password visibility controls, client validation, pending states, and separate feedback for invalid credentials and duplicate registration.
- Protected `/profile` by checking the REST session with FastAPI before rendering the page. The same-origin API route keeps the REST token in an HTTP-only, SameSite=Lax cookie and sets Secure on HTTPS. Browser responses omit the FastAPI tokens. Private endpoints use the authenticated token for identity.
- Profile editing uses delivery cities from the original restaurant dataset, the three dietary choices from the schema, and the seven catalog allergens. Allergy restrictions have a separate fieldset. Profiles save optional paired coordinates and a budget in integer paise. Existing saved values remain available for editing.
- Logout removes the session cookie and clears account-specific state in the storefront. Expiry clears the stale cookie on a rejected API request and returns the user to sign-in. Backend profile, cart, conversation, and order ownership rules remain in place.

## Verification

Headless Edge and direct HTTP assertions ran against the local Compose frontend, FastAPI, and PostgreSQL. Test accounts used generated credentials, and the checkout test used a simulated order.

| # | Test | Observed result | Status |
| --- | --- | --- | --- |
| 1 | New registration | HTTP 201 opened onboarding. The password field enforced the minimum length and its visibility control worked at 360 px. | PASS |
| 2 | Sign-in | A registered user signed in from the protected profile redirect and saw their saved settings. | PASS |
| 3 | Invalid password | The browser showed the credential rejection and offered another attempt. | PASS |
| 4 | Duplicate registration | The API returned 409 and the form directed the user to sign in. | PASS |
| 5 | Unauthorized route protection | Guest `/profile` redirected to sign-in. Anonymous profile, cart, chat, and order requests returned 401. | PASS |
| 6 | Session persistence | The HTTP-only cookie survived reload. The authenticated profile reloaded and the cookie was inaccessible to browser JavaScript. | PASS |
| 7 | Profile creation and update | Saved Pune, vegetarian, peanut allergy, paired coordinates and ₹350.50. Updating the budget to ₹350 persisted 35,000 paise. A single coordinate was rejected by the form. | PASS |
| 8 | Profile persistence after refresh | Reload restored city, budget and allergy selection. Subsequent sign-in restored the same profile. | PASS |
| 9 | Saved allergies in Genie | A live request for Pav Bhaji returned four dishes matching the saved Pune, vegetarian, peanut and ₹350 constraints, with the search executed over MCP. In a separate control, Commerce accepted Peanut Chikki for an unrestricted account and rejected it with 422 for the account with a saved peanut allergy. The restricted cart remained empty. | PASS |
| 10 | Cross-user isolation | Account B retained its own profile and empty cart. The route rejected a request targeting another profile, FastAPI rejected a submitted user ID, and B received 404 for A’s conversation and simulated order. | PASS |
| 11 | Logout | The browser removed the cookie, conversation and draft. The protected API then returned 401. | PASS |
| 12 | Expired session | An actually expired REST JWT issued inside the local backend fixture triggered sign-in with an expiry message. The protected API returned 401 and cleared the stale cookie. | PASS |

ESLint, TypeScript, and the production build passed. The Compose frontend became healthy. The existing backend regression suite returned **22 passed, 1 skipped** on SQLite. The skipped test requires PostgreSQL checkout locking and was outside this change. The browser run completed without page exceptions. The production client bundle scan found no matching bearer tokens, backend secrets, or private service URLs.

## Modified files

- `frontend/app/register/page.tsx`, `frontend/app/sign-in/page.tsx`, `frontend/app/profile/page.tsx`
- `frontend/app/backend.ts` and `frontend/app/api/genie/[...path]/route.ts`
- `frontend/components/account.tsx`, `frontend/components/account-page.tsx`, `frontend/components/app-shell.tsx`
- `frontend/app/globals.css`
- `docs/DAY_3_TASK_2_REPORT.md`

## Known limitations

- The FastAPI profile schema supports coordinates. It has no full-name or street-address field.
- The current backend issues one-hour REST tokens. Logout clears the browser session. It does not revoke an independently held REST token before its expiry.
- The live preference check used a named catalog dish. Broader discovery prompts returned no matches during verification. Chat intent behavior remains in the existing implementation.
- Browser verification used Edge on the local HTTP stack. HTTPS cookie behavior was configured and was not tested through a public deployment.

**READY FOR TASK 3**
