import '../audit/audit.js';
import mongoose from 'mongoose';

// A user's saved delivery address book. Unlike Enquiry.deliveryAddress (a
// per-enquiry immutable snapshot) or DealerProfile's single business
// address, these are reusable, individually manageable entries a customer
// or dealer picks from at checkout - so (unlike those two) each entry keeps
// its own auto _id for direct addressing via PUT/DELETE /addresses/:id.
const savedAddressSchema = new mongoose.Schema(
  {
    label: {
      type: String,
      trim: true,
      maxlength: [50, 'Label cannot exceed 50 characters'],
      default: 'Address',
    },
    line1: {
      type: String,
      required: [true, 'Address line 1 is required'],
      trim: true,
      maxlength: [255, 'Address line 1 cannot exceed 255 characters'],
    },
    line2: {
      type: String,
      trim: true,
      maxlength: [255, 'Address line 2 cannot exceed 255 characters'],
      default: '',
    },
    city: {
      type: String,
      required: [true, 'City is required'],
      trim: true,
      maxlength: [100, 'City cannot exceed 100 characters'],
    },
    state: {
      type: String,
      required: [true, 'State is required'],
      trim: true,
      maxlength: [100, 'State cannot exceed 100 characters'],
    },
    pincode: {
      type: String,
      required: [true, 'Pincode is required'],
      trim: true,
      match: [/^\d{6}$/, 'Please enter a valid 6-digit pincode'],
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

const userSchema = new mongoose.Schema(
  {
    sidebarOrder: {type:[new mongoose.Schema({label:String,paths:[String]},{_id:false})],default:[]},
    enquirySubmissionVersion: { type: Number, default: 0, select: false },
    marketingPreferences: { email: { type: Boolean, default: false }, push: { type: Boolean, default: false }, updatedAt: Date },
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      maxlength: [100, 'Full name cannot exceed 100 characters'],
    },
    name: {
      type: String,
      trim: true,
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    email: {
      type: String,
      required: [function () {
        return !this.roleChangedByAdmin
          && !(this.role === 'customer' && ['pos', 'admin'].includes(this.createdVia))
          && !(this.role === 'installer' && this.createdVia === 'admin');
      }, 'Email address is required'],
      trim: true,
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email address'],
    },
    phone: {
      type: String,
      trim: true,
    },
    createdVia: { type: String, enum: ['signup', 'pos', 'admin'], default: 'signup' },
    posBillingProfile: {
      type: new mongoose.Schema({
        name: { type: String, trim: true, maxlength: 100 }, email: { type: String, trim: true, maxlength: 150 },
        whatsappNumber: { type: String, trim: true }, address: { type: String, trim: true, maxlength: 500 },
        city: { type: String, trim: true, maxlength: 100 }, state: { type: String, trim: true, maxlength: 100 },
        stateCode: { type: String, trim: true }, pincode: { type: String, trim: true }, gstin: { type: String, trim: true },
      }, { _id: false }),
      default: undefined,
    },
    dob: {
      type: Date,
    },
    googleId: {
      type: String,
      trim: true,
    },
    dailyPasswordId: { type: mongoose.Schema.Types.ObjectId, ref: 'EmployeeWorkCredential' },
    dailyPasswordDate: { type: String },
    passwordHash: {
      type: String,
      select: false,
    },
    installerDocuments: {
      type: [new mongoose.Schema({
        type: { type: String, enum: ['aadhaar-front', 'aadhaar-back'], required: true },
        url: { type: String, required: true, trim: true },
        publicId: { type: String, trim: true },
        uploadedAt: { type: Date, default: Date.now },
      }, { _id: false })],
      default: [],
      select: false,
    },
    showDealerPrices: { type: Boolean, default: false },
    customerDiscountPercent: { type: Number, min: 0, max: 100, select: false },
    role: {
      type: String,
      enum: ['customer', 'dealer', 'installer', 'admin'],
      default: 'customer',
      required: [true, 'User role is required'],
    },
    // Admin conversions may retain phone-only accounts without enrollment requirements.
    roleChangedByAdmin: { type: Boolean, default: false },
    isEmployee: { type: Boolean, default: false },
    accessRoleId: { type: mongoose.Schema.Types.ObjectId, ref: 'AccessRole', default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    isPhoneVerified: {
      type: Boolean,
      default: false,
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    address: {
      type: String,
      trim: true,
    },
    accountStatus: {
      type: String,
      enum: ['pending', 'active', 'blocked'],
      default: 'pending',
      required: [true, 'Account status is required'],
    },
    status: {
      type: String,
      enum: ['pending', 'active', 'blocked'],
      default: 'pending',
      required: [true, 'User status is required'],
    },
    dealerProfileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DealerProfile',
    },
    currentSessionId: {
      type: String,
      trim: true,
    },
    legalConsent: {
      privacyPolicyVersion: { type: String, trim: true },
      termsVersion: { type: String, trim: true },
      acceptedAt: { type: Date },
    },
    // Firebase Cloud Messaging device/browser registration tokens for push
    // notifications. A user can have several (multiple browsers/devices).
    fcmTokens: {
      type: [String],
      default: [],
    },
    // Reusable saved delivery addresses (customer & dealer). Selected from
    // at enquiry checkout; see address.service.js.
    savedAddresses: {
      type: [savedAddressSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

// Sync name with fullName before validation
userSchema.pre('validate', function (next) {
  if (this.fullName && !this.name) {
    this.name = this.fullName;
  } else if (this.name && !this.fullName) {
    this.fullName = this.name;
  }
  next();
});

// Partial unique indexes ensure uniqueness ONLY when email or phone is present as a string.
userSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { email: { $type: 'string' } } }
);

userSchema.index(
  { phone: 1 },
  { unique: true, partialFilterExpression: { phone: { $type: 'string' } } }
);

export const User = mongoose.model('User', userSchema);
export default User;
