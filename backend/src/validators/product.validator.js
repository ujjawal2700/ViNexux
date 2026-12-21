import { filterSelectionsSchema } from './productFilter.validator.js';
import { z } from 'zod';
import mongoose from 'mongoose';

const isValidObjectId = (val) => mongoose.Types.ObjectId.isValid(val);

const productImageSchema = z.object({
  url: z.string({ required_error: 'Image URL is required' }).trim().min(1, { message: 'Image URL cannot be empty' }),
  publicId: z.string().trim().optional(),
  altText: z.string().trim().max(150, { message: 'Alt text cannot exceed 150 characters' }).optional(),
  sortOrder: z.number().min(0, { message: 'Sort order cannot be negative' }).default(0).optional(),
});

const productSpecificationSchema = z.object({
  key: z.string({ required_error: 'Specification key is required' }).trim().min(1).max(100),
  value: z.string({ required_error: 'Specification value is required' }).trim().min(1).max(2000),
});


export const productVariantsSchema = z.array(z.object({
  _id: z.string().refine(isValidObjectId, 'Invalid variant ID').optional(),
  name: z.string().trim().min(1).max(100),
  sku: z.string().trim().max(50).optional().default(''),
  modelNumber: z.string().trim().max(100).optional(),
  model: z.string().trim().max(100).optional(),
  images: z.array(productImageSchema).max(30).optional(),
  specifications: z.array(productSpecificationSchema).max(100).superRefine((rows, ctx) => {
    if (new Set(rows.map(row => row.key.trim().toLowerCase())).size !== rows.length) ctx.addIssue({ code: 'custom', message: 'Use each specification name once per variant.' });
  }).optional(),
  standardPrice: z.number().finite().min(0).max(100000000).refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 0.00001, 'Use at most two decimal places.'),
  installerPrice: z.number().finite().min(0).max(100000000).optional().default(0),
  dealerPrice: z.number().finite().min(0).max(100000000).refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 0.00001, 'Use at most two decimal places.').default(0),
  stockQuantity: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  isActive: z.boolean().optional().default(true),
})).max(100).superRefine((rows, ctx) => {
  for (const field of ['name', 'sku', '_id']) {
    const values = rows.map(row => String(row[field] || '').trim().toLowerCase()).filter(Boolean);
    if (new Set(values).size !== values.length) ctx.addIssue({ code: 'custom', message: `Variant ${field} values must be unique.` });
  }
  if (!Number.isSafeInteger(rows.reduce((sum, row) => sum + row.stockQuantity, 0))) ctx.addIssue({ code: 'custom', message: 'Total variant stock exceeds the supported limit.' });
});

export const addProductStockSchema = {
  params: z.object({ id: z.string().refine(isValidObjectId, 'Invalid product ID') }),
  body: z.object({ quantity: z.number().int().positive().max(Number.MAX_SAFE_INTEGER), operation: z.enum(['add', 'remove']).default('add'), variantId: z.string().refine(isValidObjectId, 'Invalid variant ID').optional() }),
};

export const stockSearchSchema = {
  query: z.object({
    brandId: z.string().refine(isValidObjectId, 'Invalid brand ID').optional(),
    search: z.string().trim().max(100).optional().default(''),
    page: z.coerce.number().int().positive().optional().default(1),
    limit: z.coerce.number().int().min(1).max(50).optional().default(10),
  }),
};


const productUrlSchema = z.string().trim().max(500, 'Product URL cannot exceed 500 characters')
  .refine((value) => !value || /^https?:\/\//i.test(value), 'Product URL must start with http:// or https://')
  .optional()
  .nullable()
  .or(z.literal(''));

export const createProductSchema = {
  body: z.object({
    sku: z
      .string({ required_error: 'Product SKU is required' })
      .trim()
      .min(2, { message: 'SKU must be at least 2 characters' })
      .max(50, { message: 'SKU cannot exceed 50 characters' }),
    name: z
      .string({ required_error: 'Product name is required' })
      .trim()
      .min(2, { message: 'Product name must be at least 2 characters' })
      .max(150, { message: 'Product name cannot exceed 150 characters' }),
    hsnCode: z.string().trim().regex(/^(?:\d{4,8})?$/, 'Enter a 4 to 8 digit HSN/SAC code').optional(),
    modelNumber: z.string({ required_error: 'Model number is required' }).trim().min(1).max(100),
    model: z.string().trim().max(100).optional().default('Standard Model'),
    offerOnly: z.boolean().optional(),
    purchaseLimit: z.number().int().min(1).max(1000).optional(),
    stockQuantity: z.coerce.number().min(0, { message: 'Stock quantity cannot be negative' }).default(0).optional(),
    variants: productVariantsSchema.optional(),
    variant: z.string().trim().max(100).optional().default(''),
    warrantyType: z.enum(['text', 'link']).optional().default('text'),
    warranty: z.string().trim().max(200).optional().default(''),
    informationPhone: z.string().trim().max(20).regex(/^\+?[0-9 ]*$/, 'Information phone must contain only digits, spaces, or a leading +').optional().nullable().or(z.literal('')),
    productUrl: productUrlSchema,
    categoryId: z
      .string()
      .refine(isValidObjectId, { message: 'Invalid categoryId format. Must be a valid MongoDB ObjectId' })
      .optional()
      .nullable(),
    categoryIds: z.array(z.string().refine(isValidObjectId, { message: 'Invalid categoryId format. Must be a valid MongoDB ObjectId' })).optional().default([]),
    brandId: z.string({ required_error: 'Brand is required' }).refine(isValidObjectId, { message: 'Invalid brandId format' }),
    description: z
      .string()
      .trim()
      .max(2000, { message: 'Description cannot exceed 2000 characters' })
      .optional()
      .nullable(),
    images: z.array(productImageSchema).optional().default([]),
    specifications: z.array(productSpecificationSchema).optional().default([]),
    additionalDetails: z.array(productSpecificationSchema).max(30).optional().default([]),
    standardPrice: z
      .number({ invalid_type_error: 'Standard price must be a number' })
      .min(0, { message: 'Standard price cannot be negative' })
      .default(0)
      .optional(),
    installerPrice: z.number().finite().min(0).max(100000000).optional(),
    dealerPrice: z
      .number({ invalid_type_error: 'Dealer price must be a number' })
      .min(0, { message: 'Dealer price cannot be negative' })
      .default(0)
      .optional(),
    isNewArrival: z.boolean().optional(),
    isTrending: z.boolean().default(false).optional(),
    isLowStock: z.boolean().default(false).optional(),
    isOnDemand: z.boolean().default(false).optional(),
    isFeatured: z.boolean().default(false).optional(),
    isActive: z.boolean().default(true).optional(),
  }),
};

export const updateProductSchema = {
  params: z.object({
    id: z.string().refine(isValidObjectId, { message: 'Invalid product ID format' }),
  }),
  body: z.object({
    sku: z
      .string()
      .trim()
      .min(2, { message: 'SKU must be at least 2 characters' })
      .max(50, { message: 'SKU cannot exceed 50 characters' })
      .optional(),
    name: z
      .string()
      .trim()
      .min(2, { message: 'Product name must be at least 2 characters' })
      .max(150, { message: 'Product name cannot exceed 150 characters' })
      .optional(),
    categoryId: z
      .string()
      .refine(isValidObjectId, { message: 'Invalid categoryId format. Must be a valid MongoDB ObjectId' })
      .optional()
      .nullable(),
    categoryIds: z.array(z.string().refine(isValidObjectId, { message: 'Invalid categoryId format. Must be a valid MongoDB ObjectId' })).optional(),
    hsnCode: z.string().trim().regex(/^(?:\d{4,8})?$/, 'Enter a 4 to 8 digit HSN/SAC code').optional(),
    modelNumber: z.string().trim().min(1).max(100).optional(),
    model: z.string().trim().max(100).optional(),
    offerOnly: z.boolean().optional(),
    purchaseLimit: z.number().int().min(1).max(1000).optional(),
    stockQuantity: z.coerce.number().min(0, { message: 'Stock quantity cannot be negative' }).optional(),
    variants: productVariantsSchema.optional(),
    expectedVariants: productVariantsSchema.optional(),
    variant: z.string().trim().max(100).optional(),
    warrantyType: z.enum(['text', 'link']).optional(),
    warranty: z.string().trim().max(200).optional(),
    informationPhone: z.string().trim().max(20).regex(/^\+?[0-9 ]*$/, 'Information phone must contain only digits, spaces, or a leading +').optional().nullable().or(z.literal('')),
    productUrl: productUrlSchema,
    brandId: z.string().refine(isValidObjectId, { message: 'Invalid brandId format' }).optional().nullable(),
    description: z
      .string()
      .trim()
      .max(2000, { message: 'Description cannot exceed 2000 characters' })
      .optional()
      .nullable(),
    images: z.array(productImageSchema).optional(),
    expectedImages: z.array(z.string()).optional(),
    specifications: z.array(productSpecificationSchema).optional(),
    additionalDetails: z.array(productSpecificationSchema).max(30).optional(),
    standardPrice: z
      .number({ invalid_type_error: 'Standard price must be a number' })
      .min(0, { message: 'Standard price cannot be negative' })
      .optional(),
    installerPrice: z.number().finite().min(0).max(100000000).optional(),
    dealerPrice: z
      .number({ invalid_type_error: 'Dealer price must be a number' })
      .min(0, { message: 'Dealer price cannot be negative' })
      .optional(),
    isNewArrival: z.boolean().optional(),
    isTrending: z.boolean().optional(),
    isLowStock: z.boolean().optional(),
    isOnDemand: z.boolean().optional(),
    isFeatured: z.boolean().optional(),
    isActive: z.boolean().optional(),
  }),
};

// Drafts may be incomplete, while supplied values still obey type and size limits.
const draftSpecificationSchema = z.object({
  key: z.string().trim().max(100).default(''),
  value: z.string().trim().max(2000).default(''),
});
const draftFields = {
  isActive: z.literal(false),
  sku: z.string().trim().max(50).optional(),
  name: z.string().trim().max(150).optional(),
  modelNumber: z.string().trim().max(100).optional(),
  brandId: z.string().refine(isValidObjectId, 'Invalid brandId format').nullable().optional(),
  specifications: z.array(draftSpecificationSchema).optional(),
  additionalDetails: z.array(draftSpecificationSchema).max(30).optional(),
};
createProductSchema.body = z.union([createProductSchema.body.extend(draftFields), createProductSchema.body]);
updateProductSchema.body = z.union([updateProductSchema.body.extend(draftFields), updateProductSchema.body]);

export const getProductByIdSchema = {
  params: z.object({
    id: z.string().refine(isValidObjectId, { message: 'Invalid product ID format' }),
  }),
};

export const deleteProductSchema = {
  params: z.object({
    id: z.string().refine(isValidObjectId, { message: 'Invalid product ID format' }),
  }),
};

export const getProductsQuerySchema = {
  query: z.object({
    search: z.string().max(200).optional(),
    brandSlug: z.string().max(150).optional(),
    inStock: z.enum(['true', 'false']).optional(),
    lowStock: z.enum(['true', 'false']).optional(),
    availability: z.string().max(100).refine((value) => {
      if (value === 'none') return true;
      const allowed = new Set(['in-stock', 'low-stock', 'on-order', 'out-of-stock']);
      const statuses = value.split(',').filter(Boolean);
      return statuses.length > 0 && statuses.every((status) => allowed.has(status));
    }, { message: 'Invalid availability filter' }).optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    customFilters: z.string().max(25000).refine(value => { try { return filterSelectionsSchema.safeParse(JSON.parse(value)).success; } catch { return false; } }, 'Choose valid filter options.').optional(),
    specs: z.string().max(10000).refine((value) => {
      try { return z.record(z.string().max(100), z.array(z.string().max(2000)).max(30)).safeParse(JSON.parse(value)).success; }
      catch { return false; }
    }, { message: 'Specifications must be a JSON object of string arrays' }).optional(),
    headerCategory: z.string().max(2000).optional(),
    mainCategory: z.string().max(2000).optional(),
    subCategory: z.string().max(2000).optional(),
    categoryId: z.string().optional(),
    ...Object.fromEntries(['headerCategoryIds', 'mainCategoryIds', 'subCategoryIds'].map(key => [key,
      z.string().max(25000).regex(/^[a-f\d]{24}(,[a-f\d]{24})*$/i, 'Select valid category IDs.').optional(),
    ])),
    exactCategory: z.enum(['true', 'false']).optional(),
    category: z.string().optional(),
    categorySlug: z.string().optional(),
    brand: z.string().optional(),
    isNewArrival: z.enum(['true', 'false']).optional(),
    isTrending: z.enum(['true', 'false']).optional(),
    stockUpdatedOnly: z.enum(['true', 'false']).optional(),
    isFeatured: z.string().optional(),
    isActive: z.string().optional(),
    includeFacets: z.enum(['true', 'false']).optional(),
    page: z
      .string()
      .refine((val) => !isNaN(val) && parseInt(val, 10) >= 1, { message: 'Page must be a positive integer >= 1' })
      .optional(),
    limit: z
      .string()
      .refine((val) => !isNaN(val) && parseInt(val, 10) >= 1 && parseInt(val, 10) <= 100, {
        message: 'Limit must be between 1 and 100',
      })
      .optional(),
    sortBy: z
      .enum(['name', 'modelNumber', 'sku', 'createdAt', 'standardPrice', 'dealerPrice', 'stockQuantity', 'sortOrder', 'categoryPriority', 'updatedAt', 'stockUpdatedAt'], {
        invalid_type_error: 'Invalid sortBy field',
      })
      .optional(),
    sortOrder: z.enum(['asc', 'desc']).optional(),
  }),
};

export const productPositioningSchema = {
  params: z.object({ id: z.string().refine(isValidObjectId, 'Invalid header category ID') }),
  body: z.object({ productPriority: z.number().int().min(0).max(1000000).nullable() }).strict(),
};
