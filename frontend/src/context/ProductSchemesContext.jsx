import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import api from '../api/axios';
import { ProductSchemesContext as Context } from './productSchemesStore';
export function ProductSchemesProvider({children}) {
 const {pathname}=useLocation();const admin=pathname==='/admin'||pathname.startsWith('/admin/');
 const [offers,setOffers]=useState([]);
 useEffect(()=>{
  if(admin)return undefined;
  let active=true;const refresh=()=>api.get('/offers',{skipGlobalLoader:true}).then(response=>{if(active)setOffers(response.data.data?.offers||[]);}).catch(()=>{});
  refresh();const timer=setInterval(refresh,30000);window.addEventListener('focus',refresh);
  return()=>{active=false;clearInterval(timer);window.removeEventListener('focus',refresh);};
 },[admin]);
 return <Context.Provider value={offers}>{children}</Context.Provider>;
}
