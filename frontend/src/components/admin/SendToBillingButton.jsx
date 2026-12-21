import { POS_ENABLED } from '../../../../shared/operationsAvailability.js';
import { adminRecordPath } from '../../../../shared/adminRecordRouting.js';
import { Link } from 'react-router-dom';
import { useNavigate } from 'react-router-dom';
import { Receipt } from 'lucide-react';
import Button from '../ui/Button';
import useConfirm from '../../hooks/useConfirm';
import { sendToBillingConfirmation } from '../../lib/billingConfirmations';

export default function SendToBillingButton({ order, className = '' }) {
  const confirm = useConfirm(), navigate = useNavigate();
  const send = async () => {
    if (await confirm(sendToBillingConfirmation(order))) navigate(`/admin/pos?order=${order._id}`);
  };
  // POS paused: keep original handler below, divert to manual order documents.
  if (!POS_ENABLED) return <Link className={`inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-semibold hover:bg-muted ${className}`} to={`${adminRecordPath(order)}#order-documents`}>Order documents</Link>;
  return <Button type="button" variant="outline" size="sm" className={className} onClick={send}><Receipt className="mr-1.5 h-4 w-4" />Send to billing</Button>;
}
