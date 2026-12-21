import { offerIsLive, eligibleOfferQuantity, eligibleOfferValue, offerRewardQuantity } from '../../shared/offerRewards.js';
import { productLineKey } from '../../shared/productVariants.js';
const offer={isActive:true,eligibility:'brand',brandId:'trueview',categoryIds:['camera'],rewardProductId:'coin',minimumQuantity:100,rewardQuantity:1,repeatReward:false};
const products=new Map([['a',{isActive:true,brandId:'trueview',categoryId:'camera'}],['b',{isActive:true,brandId:'trueview',categoryId:'camera'}],['sd',{isActive:true,brandId:'trueview',categoryId:'accessory'}],['coin',{isActive:true,brandId:'trueview',categoryId:'camera'}]]);
test('brand and category eligibility combines different products and variants, excluding unrelated products and gifts',()=>{
 const lines=[{productId:'a',variantId:'black',quantity:50},{productId:'a',variantId:'white',quantity:20},{productId:'b',quantity:30},{productId:'sd',quantity:200},{productId:'coin',quantity:100},{productId:'a',quantity:100,isReward:true}];
 expect(eligibleOfferQuantity(offer,lines,products)).toBe(100);
});
test('reward follows threshold in both directions and defaults to one bundle per cart',()=>{
 expect([99,100,99,200].map(q=>offerRewardQuantity(offer,q))).toEqual([0,1,0,1]);
 expect(offerRewardQuantity({...offer,repeatReward:true,rewardQuantity:2},250)).toBe(4);
});
test('explicit selected products ignore other products in the same brand',()=>{
 expect(eligibleOfferQuantity({...offer,eligibility:'products',productIds:['b']},[{productId:'a',quantity:90},{productId:'b',quantity:10}],products)).toBe(10);
});
test('inactive, missing and reward-only products cannot qualify',()=>{
 const catalog=new Map([...products,['a',{...products.get('a'),offerOnly:true}],['b',{...products.get('b'),isActive:false}]]);
 expect(eligibleOfferQuantity(offer,[{productId:'a',quantity:100},{productId:'b',quantity:100},{productId:'missing',quantity:100}],catalog)).toBe(0);
});
test('schedules respect exact start and end boundaries and paused offers',()=>{
 const now=Date.parse('2026-12-14T12:00:00Z');
 expect(offerIsLive({...offer,startsAt:new Date(now),endsAt:new Date(now+1)},now)).toBe(true);
 expect(offerIsLive({...offer,endsAt:new Date(now)},now)).toBe(false);
 expect(offerIsLive({...offer,startsAt:new Date(now+1)},now)).toBe(false);
 expect(offerIsLive({...offer,isActive:false},now)).toBe(false);
});

test('value rewards follow exact currency thresholds, removal and optional repeat bundles',()=>{
 const scheme={...offer,qualificationType:'value',minimumValue:50000};
 expect([49999.99,50000,49999.99,100000].map(value=>offerRewardQuantity(scheme,value))).toEqual([0,1,0,1]);
 expect(offerRewardQuantity({...scheme,repeatReward:true,rewardQuantity:2},125000)).toBe(4);
 expect(offerRewardQuantity({...scheme,minimumValue:0},100)).toBe(0);
});
test('value qualification uses eligible paid variant prices and never client price snapshots or free rewards',()=>{
 const scheme={...offer,qualificationType:'value',eligibility:'brand-products',productIds:['a']};
 const lines=[{productId:'a',variantId:'black',quantity:2,priceSnapshot:999999},{productId:'a',variantId:'white',quantity:1},{productId:'b',quantity:100},{productId:'a',variantId:'white',quantity:100,isReward:true}];
 const prices=new Map([[productLineKey('a','black'),15000],[productLineKey('a','white'),20000],[productLineKey('b'),30000]]);
 expect(eligibleOfferValue(scheme,lines,products,prices)).toBe(50000);
 expect(eligibleOfferValue({...scheme,brandId:'other'},lines,products,prices)).toBe(0);
 expect(eligibleOfferValue(scheme,lines,products,new Map())).toBe(0);
});
test('all-products spend includes paid copies of a normal reward product but excludes free or missing lines',()=>{
 const scheme={...offer,qualificationType:'value',eligibility:'all'};
 const lines=[{productId:'coin',quantity:2},{productId:'sd',quantity:1},{productId:'missing',quantity:100},{productId:'coin',quantity:99,isReward:true}];
 const prices=new Map([[productLineKey('coin'),0.1],[productLineKey('sd'),0.1],[productLineKey('missing'),9999]]);
 expect(eligibleOfferValue(scheme,lines,products,prices)).toBe(0.3);
 expect(offerRewardQuantity({...scheme,minimumValue:0.3},0.3)).toBe(1);
});
