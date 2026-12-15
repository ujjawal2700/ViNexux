# Storefront release verification — 16 December 2026

Scope: storefront header and search, compact cart and cart notification, two-step checkout, saved shipping/payment choices, account details, mobile profile navigation, and authentication typography. Includes the corresponding customer and admin enquiry views.

| Check | Result |
| --- | --- |
| Unit tests | 873 passed across 94 suites |
| API tests | 515 passed across 26 suites |
| Backend integration | 70 of 70 files passed in a complete clean rerun; cleanup verified |
| Development browsers, Chromium | 636 passed across 101 browser files |
| Production-build browsers, Chromium | 634 passed; two development-only checks intentionally skipped |
| Frontend storage consent | Passed |
| Production frontend build | Passed |
| Frontend lint | No errors; 200 existing warnings |
| Repository integrity and whitespace checks | Passed |
| Provider configuration | Passed; configuration inspection only |

Every available test file was exercised: 94 unit, 26 API, 70 integration, 101 browser, and one standalone storage test file.

## Corrections and reruns

The first production browser run found a route-transition race: a deferred search-reset effect could erase a newly typed header query. Search draft state now resolves against the current navigation before rendering the input. The header tests also wait for the destination page and verify the filled input before submitting. All 24 targeted production search/header cases passed, followed by another complete unit/API run and successful complete development and production browser reruns. The two production skips replace an unbundled module or test development hot reload; both passed in development.

The first integration run exhausted the temporary MongoDB process's file handles near its final three files. A fresh isolated replica set used zero snapshot-history retention for disposable test collections, followed by a complete successful 70-file rerun. No application or production database settings changed. No disposable databases remained afterward; both owned temporary servers were stopped and their data directories removed.

## Scope of verification

Browser tests use mocked API fixtures against both the development server and the compiled production preview. Integration tests use isolated local MongoDB databases with simulated external transports. Provider checks inspect configuration without sending email, SMS or push messages. These results do not establish deployed production health or live provider delivery.

Environment files, generated builds and browser reports are excluded from Git.

## Commands

```sh
npm run test
npm run test:integration
npm run test:e2e
npm run test:e2e:production
npm --prefix frontend run lint
node frontend/tests/storageConsent.test.js
npm run test:providers
node scripts/check-repository-integrity.mjs
git diff --check
```
