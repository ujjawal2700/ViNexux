/** TEMPORARY BUSINESS PAUSE — requested December 2026.
 * Do not delete POS, sales registers, delivery notes, returns, ledger code or data.
 * These switches comment those systems out of the running UI/API while manual
 * order documents are used. Bill setup intentionally remains available.
 * Restoration: read docs/paused-pos-and-manual-orders.md before enabling.
 */
export const POS_ENABLED = false;
export const LEDGER_ENABLED = false;
export const isPausedOperationsPath = path => (!POS_ENABLED && /^\/admin\/pos(?:[/?]|$)/.test(path)) || (!LEDGER_ENABLED && /^\/admin\/ledger(?:[/?]|$)/.test(path));
