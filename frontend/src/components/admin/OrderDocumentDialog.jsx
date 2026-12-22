import { accountIdentity } from '../../../../shared/accountIdentity.js';
import {useState} from 'react';
import {FileText, Truck, UploadCloud, Download, Trash2, CheckCircle2, Package} from 'lucide-react';
import './order-documents.css';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import adminService from '../../services/adminService';
import {saveBlob} from '../../services/posService';
import {assertOrderInvoice,invoiceRequiredForStatus,orderProductIds} from '../../../../shared/orderDocuments.js';

// Shared by order tables and order details: status never changes until uploads
// succeed. Cancel keeps the status unchanged; saved documents remain on the order.
// Paperwork is optional for every status change except closing the order.
export default function OrderDocumentDialog({order,targetStatus,onClose,onSaved,readOnly=false}){
 const [current,setCurrent]=useState(order),[dispatch,setDispatch]=useState({invoiceNumber:'',courier:'',docketNumber:'',boxes:0,...order.dispatch});
 const invoiceRequired=invoiceRequiredForStatus(targetStatus);
 const [files,setFiles]=useState({invoice:null,builty:null}),[selected,setSelected]=useState([]),[scope,setScope]=useState('all'),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const save=async()=>{setBusy(true);setError('');try{
  if(scope==='selected'&&!selected.length&&(files.invoice||files.builty))throw new Error('Select at least one ordered product for this document.');
  let updated=current;
  for(const kind of ['invoice','builty'])if(files[kind]){const response=await adminService.uploadOrderDocument(order._id,kind,files[kind],scope==='all'?[]:selected);updated=response.data?.enquiry||response.enquiry;setCurrent(updated);setFiles(previous=>({...previous,[kind]:null}));}
  if(invoiceRequired&&assertOrderInvoice(updated))throw new Error(assertOrderInvoice(updated));
  await adminService.saveOrderDispatch(order._id,{...dispatch,boxes:Number(dispatch.boxes)||0});
  if(targetStatus)await adminService.updateEnquiryStatus(order._id,{status:targetStatus});
  onSaved();
 }catch(err){setError(err.response?.data?.message||err.message||'Could not save documents.');}finally{setBusy(false);}};
 const download=async doc=>{try{saveBlob(await adminService.downloadOrderDocument(order._id,doc._id),`${doc.kind}-${order.enquiryNumber}.${doc.format||'pdf'}`);}catch{setError('Could not download this document. Try again.');}};
 const remove=async doc=>{setBusy(true);try{await adminService.removeOrderDocument(order._id,doc._id);setCurrent(value=>({...value,orderDocuments:value.orderDocuments.filter(item=>item._id!==doc._id)}));}catch(err){setError(err.response?.data?.message||'Could not remove document.');}finally{setBusy(false);}};
 const documents=current.orderDocuments||[];
 const covered=!assertOrderInvoice(current);
 return <Modal isOpen onClose={()=>!busy&&onClose()} title={targetStatus?'Documents & status update':'Order documents'} description={`${order.enquiryNumber} · ${accountIdentity(order).label}`} size="xl" className="order-document-modal" closeOnOutsideClick={!busy} footer={<><span className="document-footer-note">{targetStatus?`Next status: ${targetStatus}`:'Changes are saved to this order'}</span><Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>{!readOnly&&<Button onClick={save} disabled={busy}>{busy?'Saving…':targetStatus?'Save documents & update status':'Save documents'}</Button>}</>}>
 <div className="document-workspace">
 {error&&<p role="alert" className="document-error">{error}</p>}
 <div className="document-readiness"><span className={covered?'document-state is-ready':'document-state'}><CheckCircle2 size={19}/>{covered?'Invoice ready':invoiceRequired?'Invoice needed':'No invoice yet'}</span><p>{invoiceRequired?'Add an invoice before closing this order. Builty is optional.':targetStatus?'Documents are optional for this status change. An invoice is required only when closing the order.':'Keep invoices and transport receipts together for your customer.'}</p></div>
 {!readOnly&&<fieldset disabled={busy} className="document-editor"><legend className="sr-only">Add paperwork</legend>
 <section className="document-section"><div className="document-section-heading"><FileText size={20}/><div><h3>Add paperwork</h3><p>PDF, JPG, PNG or WebP · up to 5 MB each</p></div></div>
 <label className="document-field document-scope">Document applies to<select aria-label="Document applies to" value={scope} onChange={event=>{setScope(event.target.value);setSelected(event.target.value==='all'?[]:orderProductIds(order));}}><option value="all">Whole order (all products)</option><option value="selected">Selected products</option></select></label>
 {scope==='selected'&&<div className="document-products">{orderProductIds(order).map(id=>{const item=order.items.find(item=>String(item.productId?._id||item.productId)===id);return <label key={id}><input type="checkbox" checked={selected.includes(id)} onChange={event=>setSelected(event.target.checked?[...selected,id]:selected.filter(value=>value!==id))}/>{item.productName}</label>;})}</div>}
 <div className="document-upload-grid">{['invoice','builty'].map(kind=>{const Icon=kind==='invoice'?FileText:Truck;return <label key={kind} className={`document-upload ${files[kind]?'has-file':''}`}><span className="document-upload-top"><Icon size={23}/><strong>{kind==='invoice'?'Invoice':'Builty'}</strong><span>{kind==='invoice'?(invoiceRequired?'Required to close the order':'Required only to close the order'):'Optional'}</span></span><span className="document-upload-prompt"><UploadCloud size={21}/>{files[kind]?'Change file':'Choose a file'}</span><span className="document-file-name">{files[kind]?.name||'Select a PDF or image'}</span><input aria-label={`Upload ${kind}`} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={event=>{const file=event.target.files?.[0];if(file&&file.size>5*1024*1024){setError('Each document must be 5 MB or smaller.');event.target.value='';return;}setError('');setFiles(value=>({...value,[kind]:file||null}));}}/></label>;})}</div></section>
 <section className="document-section"><div className="document-section-heading"><Package size={20}/><div><h3>Dispatch details</h3><p>Add the references your customer needs to track this order.</p></div></div><div className="document-dispatch-grid">{[['invoiceNumber','Invoice number'],['courier','Courier / transport'],['docketNumber','Docket number'],['boxes','Boxes']].map(([key,label])=><label key={key} className="document-field">{label}<input type={key==='boxes'?'number':'text'} min={key==='boxes'?0:undefined} placeholder={key==='boxes'?'0':key==='courier'?'Transport company':key==='invoiceNumber'?'e.g. INV-2026-001':'Tracking / receipt number'} maxLength={key==='courier'?150:100} value={dispatch[key]} onChange={event=>setDispatch({...dispatch,[key]:event.target.value})}/></label>)}</div></section>
 </fieldset>}
 <section className="document-library"><div className="document-section-heading"><Download size={20}/><h3>Saved documents <span className="document-count">{documents.length}</span></h3></div>{!documents.length?<div className="document-empty"><FileText size={25}/><div><strong>No documents uploaded yet</strong><p>Saved files will appear here and in the customer’s order.</p></div></div>:documents.map(doc=><div key={doc._id} className="document-saved"><FileText size={22}/><div><strong>{doc.name||doc.kind}</strong><p>{doc.kind==='invoice'?'Invoice':'Builty'} · {doc.productIds?.length?`${doc.productIds.length} selected product(s)`:'Whole order'}</p></div><button type="button" onClick={()=>download(doc)} aria-label={`Download ${doc.name||doc.kind}`} title="Download"><Download size={19}/></button>{!readOnly&&<button type="button" disabled={busy} onClick={()=>remove(doc)} aria-label={`Remove ${doc.name||doc.kind}`} title="Remove"><Trash2 size={19}/></button>}</div>)}</section>
 </div></Modal>;
}
