// Regression-only bundle for the preserved POS/ledger implementation.
// Production and normal development builds never load this configuration.
import base from '../../frontend/vite.config.js';
export default async context=>{
 const original=await base(context);
 return {...original,cacheDir:'node_modules/.vite-legacy-operations',plugins:[...original.plugins,{
  name:'test-restored-operations',enforce:'pre',
  transform(source,id){
   if(id.endsWith('/shared/operationsAvailability.js'))return source.replace('POS_ENABLED = false','POS_ENABLED = true').replace('LEDGER_ENABLED = false','LEDGER_ENABLED = true');
  },
 }]};
};
