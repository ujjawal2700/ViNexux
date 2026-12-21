import React, { useEffect, useState } from 'react';
import { Gift } from 'lucide-react';
import api from '../../api/axios';
// Preview uses the selected paid lines, so an unchecked camera cannot unlock a gift.
export default function CartOfferRewards({ items }) {
  const [snapshot,setSnapshot]=useState(null);
  const signature=JSON.stringify({items:items.map(item=>({productId:String(item.productId?._id || item.productId),variantId:item.variantId || null,quantity:item.quantity})),prices:items.map(item=>item.priceSnapshot)});
  const current = snapshot?.signature === signature ? snapshot : null;
  const rewards = current?.rewards || [];
  const error = current?.error;
  const loading = items.length > 0 && !current;
  useEffect(()=>{
    const controller=new AbortController();
    const lines=JSON.parse(signature).items;
    if(!lines.length) return;
    api.post('/offers/preview',{items:lines},{signal:controller.signal,skipGlobalLoader:true})
      .then(res=>setSnapshot({signature,rewards:res.data.data.rewards || []}))
      .catch(()=>{if(!controller.signal.aborted)setSnapshot({signature,error:true});});
    return()=>controller.abort();
  },[signature]);
  if(loading)return <p role="status" className="text-xs text-gray-500">Checking offer rewards…</p>;
  if(error)return <p className="text-xs text-amber-800">Offer preview is unavailable. Rewards will be checked again when you submit your enquiry.</p>;
  if(!rewards.length)return null;
  return <section aria-label="Free offer rewards" className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4"><h2 className="flex items-center gap-2 text-sm font-bold text-emerald-900"><Gift className="h-4 w-4"/>Your free rewards</h2>{rewards.map(reward=><div key={reward.offerId} className="flex items-center gap-3 rounded-lg bg-white p-3">{reward.productId.images?.[0]?.url&&<img src={reward.productId.images[0].url} alt="" className="h-12 w-12 object-contain"/>}<div className="min-w-0 flex-1"><p className="text-sm font-semibold">{reward.productId.name}</p><p className="text-xs text-gray-500">{reward.offerName} · Qty {reward.quantity}</p></div><span className="text-sm font-bold text-emerald-800">FREE</span></div>)}<p className="text-xs text-emerald-900">Automatically included with your selected products. Removed if your eligible quantity or cart value no longer qualifies. Subject to available reward stock at submission.</p></section>;
}
