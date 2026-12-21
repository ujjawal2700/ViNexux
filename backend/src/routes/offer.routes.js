import { retireRemovedMedia } from '../services/storage/retireMedia.js';
import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { AppError } from '../utils/AppError.js';
import { Offer } from '../models/Offer.js';
import { Product } from '../models/Product.js';
import { Brand } from '../models/Brand.js';
import { Category } from '../models/Category.js';
import { resolveVariant } from '../utils/productVariants.js';
import { liveOfferFilter, calculateOfferRewards } from '../services/offer.service.js';
import { getPublicProducts } from '../services/catalog.service.js';
import { optionalAuthenticate } from '../middlewares/auth.middleware.js';
import { uploadSingle } from '../middlewares/upload.middleware.js';
import { config } from '../config/env.js';
import { storeLocalThemeImage } from '../services/themeAssets.service.js';
import storageService from '../services/storage/storage.service.js';
const id = z.string().refine(value => mongoose.isValidObjectId(value), 'Select a valid item.');
const date = z.string().datetime().nullable().optional();
const input = z.object({
  name:z.string().trim().min(1).max(160), description:z.string().max(3000).default(''),
  posterUrl:z.string().url().max(2000).refine(value => /^https?:\/\//.test(value)), isActive:z.boolean().default(false), startsAt:date, endsAt:date,
  eligibility:z.enum(['all','products','brand','brand-products']), productIds:z.array(id).max(500).default([]), brandId:id.nullable().default(null), categoryIds:z.array(id).max(100).default([]),
  qualificationType:z.enum(['quantity','value']).default('quantity'), minimumQuantity:z.number().int().min(1).max(100000).default(1), minimumValue:z.number().finite().min(0).max(1000000000).default(0),
  rewardProductId:id, rewardVariantId:id.nullable().default(null), rewardQuantity:z.number().int().min(1).max(1000), repeatReward:z.boolean().default(false),
}).strict().superRefine((value,ctx) => {
  if (value.startsAt && value.endsAt && value.startsAt >= value.endsAt) ctx.addIssue({code:'custom',message:'End must be after start.',path:['endsAt']});
  if (['brand','brand-products'].includes(value.eligibility) && !value.brandId) ctx.addIssue({code:'custom',message:'Select a brand.',path:['brandId']});
  if (['products','brand-products'].includes(value.eligibility) && !value.productIds.length) ctx.addIssue({code:'custom',message:'Select eligible products.',path:['productIds']});
  if (value.qualificationType === 'value' && (value.minimumValue < 0.01 || Math.abs(value.minimumValue * 100 - Math.round(value.minimumValue * 100)) > 0.00001)) ctx.addIssue({code:'custom',message:'Enter a positive qualifying value with at most two decimal places.',path:['minimumValue']});
  if (value.qualificationType !== 'value' && ['products','brand-products'].includes(value.eligibility) && value.productIds.includes(value.rewardProductId)) ctx.addIssue({code:'custom',message:'The reward cannot qualify for its own offer.',path:['rewardProductId']});
});
const parse = (schema, value) => { const result = schema.safeParse(value); if (!result.success) throw new AppError(result.error.issues.map(issue => issue.message).join(' '), 400, 'VALIDATION_ERROR'); return result.data; };
const presentOffers = async offers => { const rewards = await Product.find({_id:{$in:offers.map(offer=>offer.rewardProductId)}}).select('name').lean(); const byId=new Map(rewards.map(product=>[String(product._id),product.name])); return offers.map(offer=>({...offer,rewardName:byId.get(String(offer.rewardProductId)) || 'Free reward'})); };
const reply = (res, data) => ApiResponse.success(res, 'Offer campaigns', data);
const find = async value => { parse(id, value); const offer = await Offer.findById(value); if (!offer) throw new AppError('Offer not found.',404,'NOT_FOUND'); return offer; };
const validateReferences = async data => {
  const reward = await Product.findById(data.rewardProductId);
  if (!reward || !reward.isActive) throw new AppError('Select an active reward product.',400,'VALIDATION_ERROR');
  resolveVariant(reward, data.rewardVariantId);
  if (['products','brand-products'].includes(data.eligibility) && await Product.countDocuments({ _id: { $in: [...new Set(data.productIds)] }, ...(data.eligibility === 'brand-products' ? {brandId:data.brandId} : {}), isActive: true, offerOnly: { $ne: true } }) !== new Set(data.productIds).size) throw new AppError('Eligible products must be active, available for direct purchase and belong to the selected brand when restricted.',400,'VALIDATION_ERROR');
  if (['brand','brand-products'].includes(data.eligibility) && !await Brand.exists({ _id: data.brandId, isActive: true })) throw new AppError('Select an active brand.',400,'VALIDATION_ERROR');
  if (await Category.countDocuments({ _id: { $in: [...new Set(data.categoryIds)] }, isActive: true }) !== new Set(data.categoryIds).size) throw new AppError('Select active categories.',400,'VALIDATION_ERROR');
};
export const adminOfferRoutes = Router();
adminOfferRoutes.use(authenticate, authorize('admin'));
adminOfferRoutes.get('/options', asyncHandler(async(req,res) => reply(res,{brands:await Brand.find({isActive:true}).select('name').sort({name:1}).lean(),categories:await Category.find({isActive:true}).select('name').sort({name:1}).lean()})));
adminOfferRoutes.get('/', asyncHandler(async (req,res) => reply(res,{ offers: await Offer.find().sort({ createdAt:-1 }).lean() })));
adminOfferRoutes.post('/images', uploadSingle('file', 'cms'), asyncHandler(async(req,res) => {
  let url;
  if (['dev','development'].includes(config.storageProvider)) { const local = await storeLocalThemeImage(req.file); url = `${(process.env.PUBLIC_API_URL || `${req.protocol}://${req.get('host')}${config.apiBaseUrl}`).replace(/\/$/,'')}/content/theme-assets/${local.filename}`; }
  else { url = (await storageService.uploadFile({ ...req.file, folder: 'cms/offers', category: 'cms' })).url; }
  reply(res,{url});
}));
adminOfferRoutes.post('/', asyncHandler(async(req,res) => { const data=parse(input,req.body); await validateReferences(data); reply(res,{ offer: await Offer.create({...data,createdBy:req.user._id}) }); }));
adminOfferRoutes.put('/:id', asyncHandler(async(req,res) => { const offer=await find(req.params.id); const data=parse(input,req.body); await validateReferences(data); const previous=offer.toObject(); offer.set(data); await offer.save(); await retireRemovedMedia(previous,offer); reply(res,{offer}); }));
adminOfferRoutes.delete('/:id', asyncHandler(async(req,res) => { const offer=await find(req.params.id); await offer.deleteOne(); await retireRemovedMedia(offer,null); reply(res,{deleted:true}); }));
export const publicOfferRoutes = Router();
publicOfferRoutes.get('/', asyncHandler(async(req,res) => { res.set('Cache-Control','no-store'); reply(res,{offers:await presentOffers(await Offer.find(liveOfferFilter()).select('-createdBy -__v').sort({createdAt:-1}).lean())}); }));
publicOfferRoutes.post('/preview', optionalAuthenticate, asyncHandler(async(req,res) => { const data=parse(z.object({items:z.array(z.object({productId:id,variantId:id.nullable().optional(),quantity:z.number().int().min(1).max(1000)}).strict()).max(500)}).strict(),req.body); reply(res,{rewards:await calculateOfferRewards(data.items, req.user?._id)}); }));
publicOfferRoutes.get('/:id/products', optionalAuthenticate, asyncHandler(async(req,res) => { const offer=await Offer.findOne({_id:parse(id,req.params.id),...liveOfferFilter()}).lean(); if(!offer) throw new AppError('Offer is no longer available.',404,'NOT_FOUND'); const page=parse(z.coerce.number().int().min(1).max(100000).default(1),req.query.page); res.set('Cache-Control','private, no-store'); reply(res,{offer:(await presentOffers([offer]))[0],...await getPublicProducts({page,limit:24,includeFacets:false},req.user,{offer})}); }));
