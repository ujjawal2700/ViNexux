# Full application verification — 15 December 2026

Verified the combined offers and rewards, purchase limits, enquiry cooldown, search, brand cropping, quotation, authentication and seasonal-theme changes. Every available test file was exercised: 94 unit, 26 API, 70 backend integration, 97 browser and one standalone frontend storage test file.

| Check | Result |
| --- | --- |
| Unit tests | 873 passed across 94 suites |
| API tests | 509 passed across 26 suites |
| Backend integration | All 70 files covered successfully; cleanup verified |
| Development browsers, Chromium | All 602 scenarios covered successfully across full run and affected-file reruns |
| Production-build browsers, Chromium | 600 passed; two development-only checks intentionally skipped |
| Frontend storage consent | Passed |
| Production frontend build | Passed |
| Frontend lint | Passed with 200 existing warnings and no errors |
| Repository integrity and diff whitespace | Passed |
| Provider configuration | Passed; no live delivery attempted |

The full development run passed 600 scenarios; two scenarios exceeded their time limits while browser and integration runs overlapped. Both complete affected files were rerun with a single worker: all seven scenarios passed without changes to assertions or timeouts. The production run passed all 600 applicable scenarios. The two production skips concern development hot reload and replacing an unbundled auth module; both passed in development.

The integration rerun passed 69 files and hit the runner's 90-second timeout in the employee-work file. That complete file passed independently afterward, including cleanup. An earlier integration run exhausted the temporary MongoDB process's open-file limit. The temporary database was restarted with a larger file limit and its diagnostic collector disabled before rerunning all 70 files. No application database settings were changed.

## Corrections made during verification

- Removed the admin content area's extra top padding on seasonal-theme routes so the sticky action bar aligns directly with the bottom of the admin header. Desktop and mobile browser checks assert that alignment.
- Added a concrete offer-detail route and offer API fixtures to the route-coverage harness.
- Added explicit no-active-offer fixtures to variant-cart and WhatsApp-order tests, preserving server-side reward calculation and all pricing, retry and stock assertions.

## Seasonal-theme verification

Draft deletion verifies admin authorization, required revision checks, actual removal, protection for published themes and active legacy drafts. Typography checks cover the safe font list, independent heading font/weight/spacing, persistence, rejection of unsupported font values and preview rendering. Desktop and mobile tests verify confirmation, deletion and navigation to a new theme.

## Test isolation and scope

Integration tests used a temporary MongoDB replica set on `127.0.0.1:27019` with disposable database names enforced by the runner. Email, SMS, push, storage and Google Sheets transports were simulated. Per-file cleanup was verified for all successful final runs. The disposable database left by the initial server crash was also removed; no disposable test databases remained, and the temporary MongoDB server was shut down afterward.

Browser tests use mocked API fixtures in development and production-preview mode. These checks establish local source and compiled frontend behavior, not deployed production health or real provider delivery. Environment files, generated builds and browser reports remain excluded from Git.

## Commands

```sh
npm run test
npm run test:api
npm run test:integration
npm run test:integration -- employeeWork.test.js
npm run test:e2e
npm run test:e2e -- tests/e2e/maintenanceAndSupport.spec.js tests/e2e/posCustomerFirst.spec.js --workers=1 --output=/tmp/vinexus-dec15-browser-rechecks
npm run test:e2e:production
npm --prefix frontend run lint
node frontend/tests/storageConsent.test.js
npm run test:providers
node scripts/check-repository-integrity.mjs
git diff --check
```
