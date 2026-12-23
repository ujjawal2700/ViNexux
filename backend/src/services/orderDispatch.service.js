import {Enquiry} from '../models/Enquiry.js';
import {CourierPartner} from '../models/CourierPartner.js';
import {AppError} from '../utils/AppError.js';
import {trackingUrl,stateBasePrice} from '../../../shared/shipping.js';
export async function saveOrderDispatch(id,input) {
 const order=await Enquiry.findOne({_id:id,enquiryType:{$nin:['out-of-stock','on-demand']}}).lean();
 if(!order)throw new AppError('Order not found.',404,'NOT_FOUND');
 let dispatch={...input,trackingUrl:'',trackingTemplate:'',basePrice:null,rateState:''};
 if(input.courierPartnerId){
  const partner=await CourierPartner.findById(input.courierPartnerId).lean();
  const unchanged=String(order.dispatch?.courierPartnerId)===input.courierPartnerId;
  if((!partner&&!unchanged) || (partner&&!partner.isActive&&!unchanged))throw new AppError('Choose an active courier partner, or use manual transport details.',400,'VALIDATION_ERROR');
  const template=partner?.trackingTemplate||order.dispatch?.trackingTemplate;
  dispatch={...dispatch,courier:partner?.name||order.dispatch.courier,trackingTemplate:template||'',trackingUrl:template?trackingUrl(template,input.docketNumber):order.dispatch?.docketNumber===input.docketNumber?order.dispatch.trackingUrl||'':'',basePrice:partner?stateBasePrice(partner,order.deliveryAddress?.state):order.dispatch?.basePrice??null,rateState:order.deliveryAddress?.state||''};
 }
 return Enquiry.findOneAndUpdate({_id:id},{$set:{dispatch}},{new:true,runValidators:true});
}
