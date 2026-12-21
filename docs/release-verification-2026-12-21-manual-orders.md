# Release verification — 21 December 2026

Scope: paused POS/ledger entry points with preserved implementations, manual order paperwork and status requirements, My Orders UI, and increased storefront snowfall.

## Results

| Check | Final result |
| --- | --- |
| Unit | 97 suites, 890 tests passed |
| API | 26 suites, 534 tests passed |
| Backend integration | All 73 test files passed; disposable database cleanup verified |
| Development browser | All 705 scenarios passed across the full runs and targeted reruns: 595 active and 110 preserved-operation scenarios |
| Production browser | All 595 active scenarios passed across the full run and header rerun |
| Preserved-operation production browser | 108 passed; two development-only scenarios skipped (both passed in development) |
| Production builds | Normal and isolated preserved-operation builds passed; normal production build produced last |
| Frontend lint | Passed with existing warnings |
| Provider configuration diagnostic | Passed; no live messages sent |

Initial failures were resolved before release. Fixtures were updated for the intentional Orders/Bill setup navigation, hidden balance panels, and mandatory invoice requirements. The production sticky-header test had an ambiguous `main` locator after catalogue loading; it now sizes the outer main explicitly. All 11 header scenarios passed on the production rerun.

The integration run exceeded the local MongoDB file-handle limit during this large run. Remaining files were rerun against a fresh disposable replica set with more aggressive idle-file cleanup. The union of successful results covers every integration test file. No disposable databases remained; the owned MongoDB process was stopped and its temporary data directories removed.

Browser tests use the repository's mocked API fixtures. Backend integration tests exercise the HTTP/database contracts. Preserved POS/ledger coverage uses isolated test-only substitutions documented in [paused-pos-and-manual-orders.md](paused-pos-and-manual-orders.md); the shipped switches remain disabled. These checks do not assert deployed-service health or live third-party delivery.

Local evidence logs: `/tmp/vinexus-release-unit-final.log`, `/tmp/vinexus-release-api.log`, `/tmp/vinexus-release-integration-final.log`, `/tmp/vinexus-release-integration-remaining.log`, `/tmp/vinexus-release-e2e-clean.log`, `/tmp/vinexus-release-dev-recheck.log`, `/tmp/vinexus-release-legacy-e2e.log`, `/tmp/vinexus-release-legacy-recheck.log`, `/tmp/vinexus-release-legacy-extra.log`, `/tmp/vinexus-release-legacy-production.log`, `/tmp/vinexus-release-production.log`, `/tmp/vinexus-release-production-header-recheck.log`, `/tmp/vinexus-release-dev-header-recheck.log`, and `/tmp/vinexus-release-lint-final.log`.
