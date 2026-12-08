import { Info } from 'lucide-react';

export default function DealerDiscountHelp() {
  return <details className="inline-block align-middle text-xs font-normal">
    <summary aria-label="How dealer price adjustments work" title="How dealer price adjustments work" className="inline-flex cursor-pointer list-none items-center rounded-full p-1 text-slate-500 focus-visible:outline-2 focus-visible:outline-primary"><Info size={15} /></summary>
    <p className="my-2 rounded-lg border border-slate-200 bg-slate-50 p-3 leading-5 text-slate-700">Positive values reduce the dealer price; negative values increase it. For a ₹100 dealer price: 2% gives ₹98, −2% gives ₹102, and 0 keeps ₹100. Enter −100 to 100, with up to two decimal places. The adjustment applies after any product-specific dealer or installer pricing. Dealers see only the final price.</p>
  </details>;
}
