import {useEffect,useState} from 'react';
import {useOutletContext} from 'react-router-dom';
import {canAdmin} from '../../../../shared/adminAccess.js';
import posService from '../../services/posService';
import {POS_SELLER_DEFAULTS} from '../../../../shared/posBilling.js';
import StateCityFields from '../../components/address/StateCityFields';
import Button from '../../components/ui/Button';

// Intentionally separate from AdminPosPage: Bill setup stays available while
// checkout, delivery notes, returns and registers are commented out by the pause.
export default function AdminBillSetupPage(){
 const {adminAccess}=useOutletContext()||{};
 const [seller,setSeller]=useState(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const load=()=>posService.settings().then(value=>setSeller({...POS_SELLER_DEFAULTS,...value})).catch(error=>setMessage(error.response?.data?.message||'Could not load bill setup.'));
 useEffect(()=>{load();},[]);
 const save=async event=>{event.preventDefault();setBusy(true);setMessage('');try{setSeller(await posService.saveSettings(seller));setMessage('Bill setup saved.');}catch(error){setMessage(error.response?.data?.message||'Could not save bill setup.');}finally{setBusy(false);}};
 return <div className="space-y-6"><header><h1 className="text-2xl font-bold">Bill setup</h1><p className="mt-2 text-base text-muted-foreground">Business identity and bank details. Existing billing records stay preserved.</p></header>{message&&<p role="status">{message}</p>}{!seller?<Button onClick={load}>Retry loading setup</Button>:<form onSubmit={save} className="space-y-6 rounded-2xl border border-border bg-card p-5 sm:p-7"><fieldset disabled={busy||!canAdmin(adminAccess,'pos','write')} className="grid gap-5 sm:grid-cols-2">{[['name','Business name'],['invoicePrefix','Invoice prefix'],['address','Business address'],['gstin','GSTIN'],['email','Email'],['phone','Phone'],['accountHolder','Bank account holder'],['bankName','Bank name'],['accountNumber','Account number'],['branch','Branch'],['ifsc','IFSC'],['jurisdiction','Jurisdiction']].map(([key,label])=><label key={key} className="space-y-2 text-sm font-semibold">{label}<input className="block w-full rounded-lg border border-border bg-background px-3 py-3 text-base" value={seller[key]||''} type={key==='email'?'email':'text'} onChange={event=>setSeller({...seller,[key]:event.target.value})}/></label>)}<StateCityFields value={seller} onChange={setSeller} withStateCode includeCity={false}/><label className="space-y-2 text-sm font-semibold">GST state code<input readOnly value={seller.stateCode||''} className="block w-full rounded-lg border border-border bg-background px-3 py-3 text-base"/></label><label className="space-y-2 text-sm font-semibold sm:col-span-2">Declaration (one condition per line)<textarea rows={5} className="block w-full rounded-lg border border-border bg-background p-3 text-base" value={(seller.declarations||[]).join('\n')} onChange={event=>setSeller({...seller,declarations:event.target.value.split('\n')})}/></label></fieldset>{canAdmin(adminAccess,'pos','write')&&<Button type="submit" disabled={busy}>{busy?'Saving…':'Save invoice setup'}</Button>}</form>}</div>;
}
