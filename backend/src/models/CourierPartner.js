import mongoose from 'mongoose';
const schema = new mongoose.Schema({
 name: {type:String,required:true,trim:true,maxlength:150},
 trackingTemplate: {type:String,required:true,maxlength:1500},
 isActive: {type:Boolean,default:true},
 statePrices: [{_id:false,state:{type:String,required:true,trim:true},price:{type:Number,required:true,min:0}}]
}, {timestamps:true});
export const CourierPartner = mongoose.model('CourierPartner',schema);
