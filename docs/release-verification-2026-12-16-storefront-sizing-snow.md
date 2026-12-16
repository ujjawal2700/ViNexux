# Storefront sizing and temporary snowfall verification — 16 December 2026

Scope: larger storefront search/navigation/shopping controls, larger product overview and specification tables, full-width Trending/New Arrivals rows, and temporary snowfall restricted to storefront routes. Admin login and all `/admin` routes exclude snowfall. The effect uses `react-snowfall` 2.4.0, ignores pointer input, reduces particle count on mobile, stops when hidden or reduced motion is requested, and can be disabled with `VITE_TEMPORARY_SNOWFALL=false` at build time.

| Check | Result |
| --- | --- |
| Unit | 873 passed across 94 suites |
| API | 515 passed across 26 suites |
| Integration | All 70 files passed in one complete run; cleanup verified |
| Development browser | 645 passed |
| Production-build browser | 643 passed; two development-only checks intentionally skipped |
| Frontend production build | Passed |
| Frontend lint | No errors; 200 existing warnings |
| Storage consent | Passed |
| Provider configuration | Passed; no live delivery attempted |
| Repository integrity and whitespace | Passed |

Every available test file was exercised: 94 unit, 26 API, 70 integration, 102 browser and one standalone storage test file. Both complete browser runs passed without failures. The production skips replace an unbundled module or exercise development hot reload; both passed in development.

The sizing checks cover 390, 1440, 1920 and 2560 pixel layouts, edge-to-edge product rows, six/seven desktop columns, larger table text and absence of horizontal page overflow. Existing header checks also cover 320, 768 and 1024 pixels. Snowfall checks confirm click-through navigation, exclusion from admin login/dashboard, return to storefront, and live reduced-motion changes.

Integration tests used disposable databases on an isolated local MongoDB replica set at port 27019 with simulated external transports. Cleanup was verified for every file; no disposable databases remained. The temporary server was stopped and its data directory removed. Browser tests use mocked API fixtures. These checks verify local source and compiled preview behavior, not deployed production health or live provider delivery.

Environment files, generated builds and test reports remain excluded from Git.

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
