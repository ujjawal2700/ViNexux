// Preserve regression coverage of intentionally paused systems. This list is
// consumed only by test runners; the shipped application keeps both flags false.
export const legacyBrowserSpecs = ['appRecovery','confirmations','officeAccess','productVariants','accountLayoutBalances','adminNumberInputs','bulkDeliveryNotes','customerInvoices','deliveryNotes','detailedReports','ledger','posBillTypeSwitch','posBilling','posCorrections','posArrival','posPrivacy','posCheckoutRecovery','posCustomerFirst','posInvoiceActions','posReturns','posScanner','posSplitLayout','whatsappBilling'];
export const legacyBackendTest = name => /^(pos|ledger|accountLedger|deliveryNotes|detailedReports|adminCrud)/i.test(name);
