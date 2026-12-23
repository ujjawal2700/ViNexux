import '../audit/audit.js';
import { SHIPPING_METHODS, PAYMENT_METHODS } from '../../../shared/checkoutOptions.js';
import mongoose from 'mongoose';
import { ENQUIRY_STATUSES } from '../../../shared/enquiryStatuses.js';

const enquiryItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: [true, 'Product ID is required'],
    },
    variantId: { type: mongoose.Schema.Types.ObjectId, default: null },
    isReward: { type: Boolean, default: false },
    offerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Offer', default: null },
    offerName: { type: String, default: '' },
    variantName: { type: String, default: '' },
    productName: {
      type: String,
      required: [true, 'Product name snapshot is required'],
      trim: true,
    },
    productImageUrl: { type: String, trim: true, default: '' },
    sku: { type: String, trim: true, default: '' },
    modelNumber: { type: String, trim: true, default: '' },
    modelName: { type: String, trim: true, default: '' },
    quantity: {
      type: Number,
      required: [true, 'Quantity is required'],
      min: [1, 'Quantity must be at least 1'],
      validate: {
        validator: Number.isInteger,
        message: 'Quantity must be an integer',
      },
    },
    priceShown: {
      type: Number,
      required: [true, 'Price shown snapshot is required'],
      default: 0,
      min: [0, 'Price shown cannot be negative'],
    },
  },
  { _id: false }
);

const enquiryNoteSchema = new mongoose.Schema(
  {
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Admin ID is required'],
    },
    note: {
      type: String,
      required: [true, 'Note text is required'],
      trim: true,
      maxlength: [1000, 'Note text cannot exceed 1000 characters'],
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const enquiryReplySchema = new mongoose.Schema(
  {
    adminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    message: { type: String, required: true, trim: true, maxlength: [1000, 'Reply cannot exceed 1000 characters'] },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const deliveryAddressSchema = new mongoose.Schema(
  {
    line1: { type: String, trim: true, default: '' },
    line2: { type: String, trim: true, default: '' },
    city: { type: String, trim: true, default: '' },
    state: { type: String, trim: true, default: '' },
    pincode: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const enquirySchema = new mongoose.Schema(
  {
    source: { type: String, enum: ['storefront', 'whatsapp'], default: 'storefront' },
    requestId: { type: String, maxlength: 100 },
    enquiryType: { type: String, enum: ['order', 'out-of-stock', 'on-demand'], default: 'order' },
    customerMessages: { type: [{ message: { type: String, required: true, trim: true, maxlength: 1000 }, createdAt: { type: Date, default: Date.now } }], default: [] },
    lastReadReplyCount: { type: Number, default: 0, min: 0 },
    enquiryNumber: {
      type: String,
      required: [true, 'Enquiry number is required'],
      unique: true,
      trim: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
    },
    companyName: { type: String, trim: true, default: '' },
    contactName: {
      type: String,
      required: [true, 'Contact name snapshot is required'],
      trim: true,
    },
    contactEmail: {
      type: String,
      required: function () { return this.enquiryType === 'order'; },
      trim: true,
      lowercase: true,
    },
    contactPhone: {
      type: String,
      required: function () { return this.enquiryType === 'order'; },
      trim: true,
    },
    // WhatsApp number the submitter wants to be reached on - may differ
    // from their account phone. Used to build the admin's wa.me deep link
    // (see admin enquiry pages) since there's no WhatsApp Business API
    // integration to send messages automatically.
    whatsappNumber: {
      type: String,
      required: function () { return this.enquiryType === 'order'; },
      trim: true,
    },
    shippingMethod: { type: String, enum: Object.keys(SHIPPING_METHODS) },
    paymentMethod: { type: String, enum: Object.keys(PAYMENT_METHODS) },
    paymentReference: { type: String, trim: true, maxlength: 150 },
    paymentDestination: { type: new mongoose.Schema({ accountName: String, bankName: String, accountNumber: String, ifscCode: String, upiId: String }, { _id: false }) },
    deliveryAddress: {
      type: deliveryAddressSchema,
      default: () => ({}),
    },
    userType: {
      type: String,
      enum: ['customer', 'dealer', 'installer'],
      required: [true, 'User type is required'],
    },
    items: {
      type: [enquiryItemSchema],
      required: [true, 'Enquiry items are required'],
      validate: {
        validator: (v) => Array.isArray(v) && v.length > 0,
        message: 'Enquiry must contain at least one item',
      },
    },
    message: {
      type: String,
      required: function () { return this.enquiryType !== 'order'; },
      trim: true,
      maxlength: [1000, 'Message cannot exceed 1000 characters'],
    },
    status: {
      type: String,
      enum: ENQUIRY_STATUSES,
      default: 'new',
      required: [true, 'Enquiry status is required'],
    },
    // Manual order paperwork; retained separately from all historical POS records.
    orderDocuments: [{kind:{type:String,enum:['invoice','builty'],required:true},url:String,publicId:String,resourceType:String,format:String,bytes:Number,name:String,mimetype:String,productIds:[mongoose.Schema.Types.ObjectId],uploadedBy:{type:mongoose.Schema.Types.ObjectId,ref:'User'},uploadedAt:{type:Date,default:Date.now}}],
    dispatch: {
      courierPartnerId: {type:mongoose.Schema.Types.ObjectId,ref:'CourierPartner',default:null},
      trackingUrl: {type:String,default:''},
      trackingTemplate: {type:String,default:''},
      basePrice: {type:Number,min:0,default:null},
      rateState: {type:String,default:''}, invoiceNumber:{type:String,trim:true,maxlength:100}, courier:{type:String,trim:true,maxlength:150}, docketNumber:{type:String,trim:true,maxlength:100}, boxes:{type:Number,min:0} },
    deliveryNoteIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'PosSale' }],
    posSaleId: { type: mongoose.Schema.Types.ObjectId, ref: 'PosSale' },
    stockDeductedAt: { type: Date, default: null },
    notes: {
      type: [enquiryNoteSchema],
      default: [],
    },
    customerReplies: { type: [enquiryReplySchema], default: [] },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    notifiedViaEmail: {
      type: Boolean,
      default: false,
    },
    syncedToGoogleSheet: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

// Retries of the same WhatsApp checkout must not create duplicate leads.
enquirySchema.index({ userId: 1, requestId: 1 }, { unique: true, partialFilterExpression: { requestId: { $type: 'string' } } });

// Indexes
enquirySchema.index({ userId: 1, createdAt: -1 });
enquirySchema.index({ userId: 1, 'items.productId': 1, createdAt: -1 });
enquirySchema.index({ status: 1, createdAt: -1 });
enquirySchema.index({ userType: 1 });
enquirySchema.index({ 'items.productId': 1 });

export const Enquiry = mongoose.model('Enquiry', enquirySchema);
export default Enquiry;
