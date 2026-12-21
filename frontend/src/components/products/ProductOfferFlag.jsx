import React from 'react';
import { BadgePercent } from 'lucide-react';
import { useProductSchemes } from '../../hooks/useProductSchemes';
export default function ProductOfferFlag({product}){
 const offers=useProductSchemes(product);if(!offers.length)return null;
 return <span data-product-offer-flag title={offers.map(offer=>offer.name).join(' · ')} className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-950"><BadgePercent size={13}/>Offer{offers.length>1?` · ${offers.length}`:''}</span>;
}
