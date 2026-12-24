import {POS_ENABLED} from '../../../../shared/operationsAvailability.js';
import './admin-arrivals.css';
import { customerTypeLabel } from '../../../../shared/adminRecordRouting.js';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BellRing, Volume2, X, ArrowUpRight } from 'lucide-react';
import apiClient from '../../api/axios';
import { isSuperAdmin } from '../../../../shared/adminAccess.js';
import { playAdminArrivalSound, unlockNotificationSound, isNotificationSoundReady, enableEnquiryNotificationSound } from '../../utils/enquiryNotificationSound';

export default function AdminArrivalAlerts({account}) {
  if(!isSuperAdmin(account))return null;
  return <ArrivalAlerts key={account?._id || account?.id} account={account}/>;
}
function ArrivalAlerts({ account }) {
  const accountId = account?._id || account?.id;
  const allowed = isSuperAdmin(account);
  const storageKey=`vinexus_admin_arrivals_${accountId}`;
  const [queue,setQueue]=useState(()=>{try{return JSON.parse(sessionStorage.getItem(storageKey)||'[]').filter(item=>(POS_ENABLED || !item.link?.startsWith('/admin/pos')) && /^\/admin\/(?:orders|enquiries|whatsapp-orders|pos|quotations)(?:[/?]|$)/.test(item.link||''));}catch{return [];}});
  useEffect(()=>{try{sessionStorage.setItem(storageKey,JSON.stringify(queue));}catch{/* Retain the live stack if session storage is full. */}},[queue,storageKey]);
  const dismiss=id=>setQueue(items=>items.filter(item=>item._id!==id));
  const [soundReady, setSoundReady] = useState(isNotificationSoundReady);
  const seen = useRef(new Set(queue.map(item=>item._id)));
  useEffect(() => {
    if (!allowed || !accountId) return;
    let cancelled = false, busy = false, cursor;
    const receive = arrival => {
      const key = String(arrival._id || arrival.data?.arrivalId || '');
      const link = arrival.link || arrival.data?.link;
      if (!POS_ENABLED && link?.startsWith('/admin/pos')) return;
      if (!key || !/^\/admin\/(?:orders|enquiries|whatsapp-orders|pos|quotations)(?:[/?]|$)/.test(link || '') || seen.current.has(key) || cancelled) return;
      seen.current.add(key);
      if (seen.current.size > 2000) seen.current.delete(seen.current.values().next().value);
      setQueue(current => [...current, { ...arrival, _id: key, link }]);
      window.dispatchEvent(new Event('admin-work-queue-updated'));
      window.dispatchEvent(new Event('admin-arrival-received'));
    };
    const push = event => { if (event.detail?.data?.type === 'admin-arrival') receive(event.detail); };
    const poll = async () => {
      if (busy || cancelled) return;
      busy = true;
      try {
        let more;
        do {
          const response = await apiClient.get('/admin/arrivals', { params: cursor ? { after: cursor } : {}, skipGlobalLoader: true });
          if (cancelled) return;
          const result = response.data?.data || {};
          (result.arrivals || []).forEach(receive);
          more = result.hasMore && result.cursor !== cursor;
          cursor = result.cursor || cursor;
        } while (more && !cancelled);
      } catch { /* Keep the cursor and retry without replaying delivered arrivals. */ }
      finally { busy = false; }
    };
    poll();
    const timer = setInterval(poll, 5000);
    window.addEventListener('focus', poll);
    window.addEventListener('vinexus-push', push);
    return () => { cancelled = true; clearInterval(timer); window.removeEventListener('focus', poll); window.removeEventListener('vinexus-push', push); };
  }, [allowed, accountId]);
  useEffect(() => { queue.forEach(item=>playAdminArrivalSound(item._id)); },[queue,soundReady]);
  useEffect(() => {
    if (!allowed) return;
    const disable = enableEnquiryNotificationSound();
    const update = () => { Promise.resolve().then(() => setSoundReady(isNotificationSoundReady())); };
    window.addEventListener('notification-sound-ready', update);
    window.addEventListener('pointerdown', update); window.addEventListener('keydown', update);
    return () => { disable(); window.removeEventListener('notification-sound-ready', update); window.removeEventListener('pointerdown', update); window.removeEventListener('keydown', update); };
  }, [allowed]);
  if (!allowed) return null;
  return <>
    <button type="button" data-notification-sound-control aria-label={soundReady ? 'Test alert sound' : 'Enable alert sound'} title={soundReady ? 'Test alert sound' : 'Enable alert sound'} className="admin-header-button text-primary" onClick={async () => { await unlockNotificationSound(); setSoundReady(isNotificationSoundReady()); if (soundReady) playAdminArrivalSound(`test:${Date.now()}`); }}>{soundReady ? <Volume2 size={17} /> : <BellRing size={17} />}<span className="hidden xl:inline">{soundReady ? 'Test alert sound' : 'Enable alert sound'}</span>{!soundReady && <i className="admin-header-dot xl:hidden" aria-hidden="true" />}</button>
    {queue.length > 0 && <aside aria-label="Incoming notifications" className="admin-arrival-stack">
      <header><span><BellRing size={17}/>Incoming activity</span><strong>{queue.length}</strong></header>
      <div className="admin-arrival-list" aria-live="polite" aria-relevant="additions removals">
      {[...queue].reverse().map(item=>{
        const name=item.customerName || item.data?.customerName || item.body?.split(' · ').slice(1).join(' · ') || 'Customer';
        const number=item.orderNumber || item.data?.orderNumber || item.body?.split(' · ')[0] || '';
        const type=item.customerType || item.data?.customerType || (number.startsWith('B2B')?'dealer':'customer');
        return <article key={item._id} role="status" aria-label="New order or enquiry" className="admin-arrival-card">
          <Link to={item.link} onClick={()=>dismiss(item._id)} className="admin-arrival-open"><div className="admin-arrival-heading"><span>{item.title}</span><ArrowUpRight size={16}/></div><div className="admin-arrival-customer"><strong>{name}</strong><span>{customerTypeLabel(type)}</span></div><p>{number}</p><small>Open details</small></Link>
          <button type="button" aria-label={`Dismiss order notification ${number}`} onClick={()=>dismiss(item._id)}><X size={16}/></button>
        </article>;
      })}
      </div><footer>Notifications stay until you open or dismiss them.</footer>
    </aside>}
  </>;
}
