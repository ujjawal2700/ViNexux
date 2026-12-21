// Source substitution for isolated Node integration tests; never imported by app.
export async function load(url, context, nextLoad){
 const result=await nextLoad(url,context);
 if(url.endsWith('/shared/operationsAvailability.js'))return {...result,source:String(result.source).replace('POS_ENABLED = false','POS_ENABLED = true').replace('LEDGER_ENABLED = false','LEDGER_ENABLED = true')};
 return result;
}
