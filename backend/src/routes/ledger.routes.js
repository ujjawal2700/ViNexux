import { Router } from 'express';
import { z } from 'zod';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { createLedgerEntry, getLedgerAccount, listLedgerAccounts, listLedgerBills } from '../services/ledger.service.js';
import { exportLedgerAccounts, exportLedgerStatement } from '../services/ledgerExport.service.js';
import { ledgerId, ledgerBillsQuery, ledgerListQuery, ledgerMutation, ledgerStatementQuery } from '../validators/ledger.validator.js';
const router = Router();
router.use(authenticate, authorize('admin'));
router.use((_req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });
const params = z.object({ id: ledgerId });
const send = (res, data, message = 'Ledger retrieved.') => ApiResponse.success(res, message, data);
const file = (res, buffer, format, filename) => {
  res.type(format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.attachment(`${filename}.${format}`).send(buffer);
};
router.get('/accounts', validate({ query: ledgerListQuery }), asyncHandler(async (req, res) => send(res, await listLedgerAccounts(req.query))));
router.get('/accounts/export', validate({ query: ledgerListQuery }), asyncHandler(async (req, res) => {
  const filters = { ...req.query, format: req.query.format || 'xlsx' };
  file(res, await exportLedgerAccounts(await listLedgerAccounts(filters, true), filters), filters.format, 'vinexus-ledger-register');
}));
router.get('/accounts/:id/statement', validate({ params, query: ledgerStatementQuery }), asyncHandler(async (req, res) => {
  const filters = { ...req.query, format: req.query.format || 'xlsx' };
  file(res, await exportLedgerStatement(await getLedgerAccount(req.params.id, filters, true), filters), filters.format, `vinexus-ledger-${req.params.id}`);
}));
router.get('/accounts/:id/bills', validate({ params, query: ledgerBillsQuery }), asyncHandler(async (req, res) => send(res, await listLedgerBills(req.params.id, req.query))));
router.get('/accounts/:id', validate({ params, query: ledgerStatementQuery }), asyncHandler(async (req, res) => send(res, await getLedgerAccount(req.params.id, req.query))));
router.post('/accounts/:id/entries', validate({ params, body: ledgerMutation }), asyncHandler(async (req, res) => send(res, await createLedgerEntry(req.params.id, req.body, req.user._id), 'Ledger updated.')));
export default router;
