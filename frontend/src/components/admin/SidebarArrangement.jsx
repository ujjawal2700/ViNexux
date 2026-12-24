import {useEffect,useState} from 'react';
import {Reorder,useDragControls} from 'framer-motion';
import {GripVertical,Settings2,RotateCcw} from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import apiClient from '../../api/axios';
import {arrangeAdminNavigation,visibleAdminNavigation} from '../../../../shared/adminNavigation.js';
import './sidebar-order.css';

function Sortable({value,label,onMove,children,className}){
 const controls=useDragControls();
 return <Reorder.Item value={value} dragListener={false} dragControls={controls} onDrag={(_event,info)=>{const list=document.querySelector('.sidebar-arrange');if(!list)return;const bounds=list.getBoundingClientRect();if(info.point.y<bounds.top+48)list.scrollTop-=12;else if(info.point.y>bounds.bottom-48)list.scrollTop+=12;}} className={className}>
  <div className="sidebar-sort-row"><button type="button" className="sidebar-drag-handle" aria-label={`Drag ${label}`} title="Drag to reorder. Or use the up and down arrow keys." onPointerDown={event=>controls.start(event)} onKeyDown={event=>{if(['ArrowUp','ArrowDown'].includes(event.key)){event.preventDefault();onMove(event.key==='ArrowUp'?-1:1);}}}><GripVertical size={20}/></button><span>{label}</span></div>{children}
 </Reorder.Item>;
}
export default function SidebarArrangement({access}){
 const navigation=JSON.stringify(visibleAdminNavigation(access));
 const [open,setOpen]=useState(false),[draft,setDraft]=useState([]),[loading,setLoading]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState('');
 useEffect(()=>{if(!open)return;let active=true;apiClient.get('/admin/access/self/sidebar').then(response=>{if(active){setDraft(arrangeAdminNavigation(JSON.parse(navigation),response.data.data.order||[]));setLoading(false);}}).catch(()=>{if(active){setError('Could not load your layout. Close and try again.');setLoading(false);}});return()=>{active=false;};},[open,navigation]);
 const move=(rows,index,offset)=>{if(index+offset<0||index+offset>=rows.length)return rows;const next=[...rows];[next[index],next[index+offset]]=[next[index+offset],next[index]];return next;};
 const save=async()=>{setSaving(true);try{const order=draft.map(group=>({label:group.label,paths:group.items.map(item=>item.path)}));await apiClient.put('/admin/access/self/sidebar',{order});window.dispatchEvent(new CustomEvent('admin-sidebar-arranged',{detail:order}));setOpen(false);}catch{setError('Could not save your layout. Please try again.');}finally{setSaving(false);}};
 return <><button type="button" onClick={()=>{setError('');setDraft([]);setLoading(true);setOpen(true);}} className="admin-arrange-trigger admin-header-button admin-tools-item" aria-label="Arrange sidebar" title="Arrange sidebar"><Settings2 size={17}/><span className="md:hidden xl:inline">Arrange sidebar</span></button>
 {open&&<Modal isOpen onClose={()=>!saving&&setOpen(false)} title="Make the sidebar yours" description="Drag groups into your preferred order, then drag sections within each group." size="lg" footer={<><Button variant="ghost" disabled={loading||saving} onClick={()=>setDraft(visibleAdminNavigation(access))}><RotateCcw size={16}/>Reset layout</Button><Button variant="outline" disabled={saving} onClick={()=>setOpen(false)}>Cancel</Button><Button disabled={loading||saving||!draft.length} onClick={save}>{saving?'Saving…':'Save layout'}</Button></>}>
 <p className="sidebar-sort-hint">Use the dotted handles to drag. With a handle focused, arrow keys also move it. Changes apply when you save.</p>{error&&<p role="alert" className="mb-4 text-destructive">{error}</p>}{loading?<p role="status">Loading your layout…</p>:<fieldset disabled={saving} className="min-w-0"><Reorder.Group layoutScroll axis="y" values={draft} onReorder={setDraft} className="sidebar-arrange" aria-label="Sidebar groups">{draft.map((group,index)=><Sortable key={group.label} value={group} label={group.label} className="sidebar-sort-group" onMove={offset=>setDraft(move(draft,index,offset))}><Reorder.Group axis="y" values={group.items} onReorder={items=>setDraft(previous=>previous.map(row=>row.label===group.label?{...row,items}:row))} className="sidebar-sort-items" aria-label={`${group.label} sections`}>{group.items.map((item,itemIndex)=><Sortable key={item.path} value={item} label={item.label} className="sidebar-sort-item" onMove={offset=>setDraft(previous=>previous.map(row=>row.label===group.label?{...row,items:move(row.items,itemIndex,offset)}:row))}/>)}</Reorder.Group></Sortable>)}</Reorder.Group></fieldset>}</Modal>}</>;
}
