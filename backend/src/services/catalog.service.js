import { User } from '../models/User.js';
import { applyDealerDiscount, dealerDiscountExpression } from '../../../shared/dealerDiscount.js';
import { applyInstallerPriceIncrease, installerPriceExpression } from '../../../shared/installerPricing.js';
import { getInstallerPriceIncreasePercent } from './installerPricing.service.js';
import { activeVariants, hasVariants, variantSummary } from '../../../shared/productVariants.js';
import { HTTP_STATUS } from '../constants/httpStatusCodes.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { ProductFilter } from '../models/ProductFilter.js';
import { readProductFilters } from '../../../shared/productFiltering.js';
import { CATEGORY_FILTER_KEYS, categoryLevels, splitFilterValues, readSpecificationSelections } from '../../../shared/categoryFiltering.js';
import { categoryMembershipStages, rollupCategoryCounts, specificationCountStages, availabilityCountStages } from '../utils/catalogFacets.js';
import { storefrontOrderingStages } from '../utils/storefrontOrdering.js';
import mongoose from 'mongoose';
import { isInventorySpecification } from '../../../shared/productSpecifications.js';
import { Category } from '../models/Category.js';
import { Product } from '../models/Product.js';
import { DealerProfile } from '../models/DealerProfile.js';
import { DealerPricing } from '../models/DealerPricing.js';
import { Brand } from '../models/Brand.js';
import { AppError } from '../utils/AppError.js';
import { getCachedCategories } from '../utils/categoryCache.js';
import { allowedTypos, editDistance, requiredSearchTokens, searchWords } from '../utils/productCatalogFields.js';
import { canViewStorefrontPrices, withoutStorefrontPrices } from '../../../shared/storefrontPricing.js';

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const slugify = (value = '') => (value || '').toString().toLowerCase().trim().replace(/^https?:\/\/(www\.)?/i, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

// Only nodes reachable from an active root belong in the public catalog.
// A disabled/missing parent must hide its whole branch, even if a child is active.
// Cached: callers must treat the returned rows as read-only.
export const getPublicCategories = () => getCachedCategories(loadPublicCategories);

const loadPublicCategories = async () => {
  const rows = await Category.find({ isActive: true }).sort({ sortOrder: 1, name: 1, _id: 1 }).lean();
  const byId = new Map(rows.map((row) => [String(row._id), row]));
  const children = new Map();
  for (const row of rows) {
    const key = row.parentId ? String(row.parentId) : '';
    if (!children.has(key)) children.set(key, []);
    children.get(key).push(row);
  }
  const categories = [];
  const visit = (parentId, ancestors = []) => {
    for (const row of children.get(parentId) || []) {
      if (ancestors.includes(String(row._id))) continue;
      const parent = byId.get(parentId);
      categories.push({ ...row, parentId: parent ? { _id: parent._id, name: parent.name, slug: parent.slug } : null });
      visit(String(row._id), [...ancestors, String(row._id)]);
    }
  };
  visit('');
  return categories;
};

export const descendantIds = (categories, rootIds) => {
  const ids = new Set(rootIds.map(String));
  let changed = true;
  while (changed) {
    changed = false;
    for (const category of categories) {
      const parentId = category.parentId?._id || category.parentId;
      if (parentId && ids.has(String(parentId)) && !ids.has(String(category._id))) {
        ids.add(String(category._id));
        changed = true;
      }
    }
  }
  return categories.filter((category) => ids.has(String(category._id))).map((category) => category._id);
};

export const effectiveFilterDefinitions = (categories, categoryId) => {
  const byId = new Map(categories.map((category) => [String(category._id), category]));
  const chain = [];
  let current = byId.get(String(categoryId));
  const visited = new Set();
  while (current && !visited.has(String(current._id))) {
    visited.add(String(current._id));
    chain.unshift(current);
    current = byId.get(String(current.parentId?._id || current.parentId || ''));
  }
  const definitions = new Map();
  for (const category of chain) {
    for (const definition of category.filterDefinitions || []) {
      definitions.set(definition.key.toLowerCase(), definition);
    }
  }
  return [...definitions.values()].sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label));
};

// Stored per product by the Product model hooks (utils/productCatalogFields.js).
const INTERNAL_CATALOG_FIELDS = ['brandKey', 'stockLevel', 'searchTokens', 'catalogFieldsVersion'];

// Vocabulary for "did you mean" spelling correction: words from active
// product names, brands and category names, with how often each appears.
const VOCABULARY_TTL_MS = 5 * 60 * 1000;
const MIN_CORRECTABLE_LENGTH = 3;
let vocabulary = null;
let vocabularyAt = 0;
let vocabularyRequest = null;

const loadSearchVocabulary = async () => {
  const counts = new Map();
  const add = (text) => {
    for (const word of searchWords(text)) {
      if (Array.from(word).length >= MIN_CORRECTABLE_LENGTH) counts.set(word, (counts.get(word) || 0) + 1);
    }
  };
  const categories = await getPublicCategories();
  categories.forEach((category) => add(category.name));
  const categoryMatch = categories.length
    ? { $or: [{ categoryId: { $in: categories.map((c) => c._id) } }, { categoryId: null }, { categoryId: { $exists: false } }] }
    : {};
  const cursor = Product.find({ isActive: true, offerOnly: { $ne: true }, ...categoryMatch })
    .select('name +brandKey')
    .lean()
    .cursor();
  for await (const product of cursor) {
    add(product.name);
    add(product.brandKey);
  }
  return counts;
};

const getSearchVocabulary = async () => {
  if (vocabulary && Date.now() - vocabularyAt < VOCABULARY_TTL_MS) return vocabulary;
  if (!vocabularyRequest) {
    vocabularyRequest = loadSearchVocabulary()
      .then((counts) => {
        vocabulary = counts;
        vocabularyAt = Date.now();
        return counts;
      })
      .finally(() => {
        vocabularyRequest = null;
      });
  }
  return vocabularyRequest;
};

// Replace each misspelled word with its closest catalog word (most common on
// ties). Words with no close match are dropped. Returns null when nothing
// usable remains.
const correctSearchTerm = async (term) => {
  const words = searchWords(term);
  if (!words.length) return null;
  const counts = await getSearchVocabulary();
  const corrected = [];
  for (const word of words) {
    if (Array.from(word).length < MIN_CORRECTABLE_LENGTH || counts.has(word)) {
      corrected.push(word);
      continue;
    }
    const max = allowedTypos(word);
    let best = null;
    for (const [candidate, frequency] of counts) {
      const distance = editDistance(word, candidate, max);
      if (distance > max) continue;
      if (!best || distance < best.distance || (distance === best.distance && frequency > best.frequency)) {
        best = { word: candidate, distance, frequency };
      }
    }
    if (best) corrected.push(best.word);
  }
  return corrected.some((word) => Array.from(word).length >= MIN_CORRECTABLE_LENGTH) ? corrected : null;
};

export const getPublicBrands = async () => {
  const categories = await getPublicCategories();
  const managed = await Brand.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean();
  const categoryMatch = categories.length
    ? { $or: [{ categoryId: { $in: categories.map((c) => c._id) } }, { categoryId: null }, { categoryId: { $exists: false } }] }
    : {};
  const counts = await Product.aggregate([
    { $match: { isActive: true, offerOnly: { $ne: true }, ...categoryMatch } },
    { $group: { _id: '$brandId', count: { $sum: 1 } } },
  ]);
  const countById = new Map(counts.filter((row) => row._id).map((row) => [String(row._id), row.count]));
  const sorted = managed.map((brand) => ({
    ...brand,
    slug: (/https?:|\/|www\./i.test(brand.slug) || !brand.slug) ? slugify(brand.name) : slugify(brand.slug),
    count: countById.get(String(brand._id)) || 0,
  }));
  const seen = new Set();
  const dedupedBrands = [];
  for (const brand of sorted) {
    const key = (brand.name || '').trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    dedupedBrands.push(brand);
  }
  return dedupedBrands;
};

// Substring search on name, SKU, model number and brand. The indexed searchTokens clause
// narrows candidates to products containing every fragment of the term; the
// regex clauses then confirm the exact substring match on those few.
const buildSearchOr = (categories, term) => {
  const regex = new RegExp(escapeRegex(term), 'i');
  const matchingCategories = categories.filter((category) => regex.test(category.name) || regex.test(category.slug));
  const textMatch = { $or: [
    { name: regex }, { sku: regex }, { modelNumber: regex }, { model: regex }, { 'variants.modelNumber': regex }, { 'variants.model': regex }, { 'variants.name': regex }, { 'variants.sku': regex },
    { specifications: { $elemMatch: { key: /^(brand|manufacturer)$/i, value: regex } } },
  ] };
  const tokens = requiredSearchTokens(term);
  return [
    // Match existing documents while their derived search fields are backfilled.
    { modelNumber: regex },
    tokens.length ? { $and: [{ searchTokens: { $all: tokens } }, textMatch] } : textMatch,
    { categoryId: { $in: descendantIds(categories, matchingCategories.map((category) => category._id)) } },
  ];
};

// Resolve only active brands from the managed directory.
const resolveBrandSlug = async (brandSlug) => {
  const normalizedSlug = slugify(brandSlug);
  let managed = await Brand.findOne({ slug: normalizedSlug, isActive: true }).select('_id name').lean();
  if (!managed) {
    const all = await Brand.find({ isActive: true }).select('_id name slug').lean();
    managed = all.find((item) => {
      const cleanSlug = (/https?:|\/|www\./i.test(item.slug) || !item.slug) ? slugify(item.name) : slugify(item.slug);
      return cleanSlug === normalizedSlug || slugify(item.name) === normalizedSlug || slugify(item.slug) === normalizedSlug;
    });
  }
  if (managed) return { brand: managed.name, managedBrandId: managed._id };
  return { brand: '__unknown_brand__', managedBrandId: null };
};

// `options` is for internal callers only (never taken from the request):
// `ids` restricts to those products; `searchWords` replaces the search term
// with words that must each match (the spelling-corrected retry).
export const getPublicProducts = async (query = {}, user = null, options = {}) => {
  const pricesVisible = canViewStorefrontPrices(user);
  if (!pricesVisible) {
    query = { ...query };
    delete query.minPrice;
    delete query.maxPrice;
    if (['standardPrice', 'dealerPrice', 'applicablePrice'].includes(query.sortBy)) query.sortBy = 'createdAt';
  }
  const includeFacets = query.includeFacets !== 'false' && query.includeFacets !== false;
  const [categories, approvedDealer, customerPricing] = await Promise.all([
    getPublicCategories(),
    user?.role === 'dealer' ? DealerProfile.findOne({ userId: user._id, status: 'approved' }).select('+dealerDiscountPercent').lean() : null,
    user?.role === 'customer' && user._id ? User.findById(user._id).select('+customerDiscountPercent').lean() : null,
  ]);
  const customerDealerPrices = customerPricing?.role === 'customer' && customerPricing.showDealerPrices === true;
  const usesDealerPrices = Boolean(approvedDealer || customerDealerPrices);
  const allowedIds = categories.map(category => category._id);
  const levels = categoryLevels(categories);
  let requestedCategoryRecord = null;
  const selections = [];
  const addCategorySelection = (dimension, value, level = null) => {
    if (!value) return;
    const requested = splitFilterValues(value).map(item => item.toLowerCase());
    const matched = categories.filter(category => (!level || levels.get(String(category._id)) === level) &&
      (requested.includes(String(category._id).toLowerCase()) || requested.includes(category.slug.toLowerCase())));
    if (matched.length === 1) requestedCategoryRecord = matched[0];
    const ids = query.exactCategory === 'true' ? matched.map(category => category._id) : descendantIds(categories, matched.map(category => category._id));
    selections.push({ dimension, condition: { $or: [{ categoryId: { $in: ids } }, { categoryIds: { $in: ids } }] } });
  };
  addCategorySelection('category', query.categoryId || query.category || query.categorySlug);
  CATEGORY_FILTER_KEYS.forEach((key, index) => addCategorySelection(key, query[key], index + 1));
  const match = { isActive: true, offerOnly: { $ne: true }, $or: [
    { categoryId: { $in: allowedIds } }, { categoryIds: { $in: allowedIds } },
    { categoryId: null }, { categoryId: { $exists: false } },
  ] };
  if (options.offer) {
    const offer = options.offer;
    const eligible = offer.eligibility === 'products' ? { _id: { $in: offer.productIds } } : { brandId: offer.brandId, ...(offer.categoryIds?.length ? { $or: [{ categoryId: { $in: offer.categoryIds } }, { categoryIds: { $in: offer.categoryIds } }] } : {}) };
    match.$and = [...(match.$and || []), eligible, { _id: { $ne: offer.rewardProductId } }];
  }
  if (query.id) match._id = new mongoose.Types.ObjectId(query.id);
  if (options.ids) match._id = { $in: options.ids.map((id) => new mongoose.Types.ObjectId(id)) };
  if (query.stockUpdatedOnly === 'true' || query.stockUpdatedOnly === true) {
    match.stockUpdatedAt = { $ne: null };
  }
  if (query.isNewArrival === 'true' || query.isNewArrival === true) match.isNewArrival = true;
  if (query.isNewArrival === 'false' || query.isNewArrival === false) match.isNewArrival = { $ne: true };
  if (query.isTrending === 'true' || query.isTrending === true) match.isTrending = true;
  if (query.isTrending === 'false' || query.isTrending === false) match.isTrending = { $ne: true };
  const searchTerm = options.searchWords ? '' : query.search?.trim() || '';
  const searchOr = searchTerm ? buildSearchOr(categories, searchTerm) : null;
  if (searchOr) {
    if (match.$or) {
      match.$and = [...(match.$and || []), { $or: match.$or }, { $or: searchOr }];
      delete match.$or;
    } else {
      match.$or = searchOr;
    }
  }
  if (options.searchWords) match.$and = [...(match.$and || []), ...options.searchWords.map(word => ({ $or: buildSearchOr(categories, word) }))];
  // Brand and stock fields are stored on each product, so every filter below
  // is a plain $match that can use indexes; nothing is computed per document
  // until the current page has been selected.
  const pipeline = [{ $match: match }];
  let brand = query.brand;
  let managedBrandId = null;
  if (query.brandSlug) ({ brand, managedBrandId } = await resolveBrandSlug(query.brandSlug));
  const managedBrands = await Brand.find({ isActive: true }).lean();
  const managedById = new Map(managedBrands.map(item => [String(item._id), item]));
  const requestedNames = String(brand || '').split(',').map(name => name.trim().toLowerCase());
  const selectedBrandIds = query.brandSlug
    ? (managedBrandId ? [managedBrandId] : [])
    : managedBrands.filter(item => requestedNames.includes(item.name.toLowerCase())).map(item => item._id);
  const brandMatch = brand ? { brandId: { $in: selectedBrandIds } } : null;
  if (brandMatch) selections.push({ dimension: 'brand', condition: brandMatch });
  if (query.lowStock === 'true' || query.lowStock === true) pipeline.push({ $match: { isLowStock: true } });

  const manualFilters = includeFacets || query.customFilters
    ? await ProductFilter.find({ isActive: true }).sort({ sortOrder: 1, name: 1, _id: 1 }).lean() : [];
  const customSelections = readProductFilters(query.customFilters);
  for (const [id, optionIds] of Object.entries(customSelections)) {
    const definition = manualFilters.find(filter => String(filter._id) === id);
    const allowed = new Set((definition?.options || []).map(option => String(option._id)));
    if (definition && definition.type !== 'checkbox' && optionIds.length > 1) throw new AppError('Choose only one option for this filter.', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.VALIDATION_ERROR);
    const valid = definition && optionIds.every(option => allowed.has(option));
    selections.push({ dimension: `custom:${id}`, condition: valid
      ? { filterOptionIds: { $in: optionIds.map(option => new mongoose.Types.ObjectId(option)) } }
      : { _id: { $in: [] } } });
  }

  const installerPercent = approvedDealer?.organisationType === 'Installer' ? await getInstallerPriceIncreasePercent() : 0;
  const discountPercent = approvedDealer?.dealerDiscountPercent || customerPricing?.customerDiscountPercent || 0;
  const pricingStages = [];
  if (approvedDealer) {
    pricingStages.push({ $lookup: {
      from: DealerPricing.collection.name, let: { productId: '$_id' },
      pipeline: [{ $match: { dealerId: approvedDealer._id, isActive: true, $expr: { $eq: ['$productId', '$$productId'] } } }],
      as: '_pricing',
    } });
  }
  const isInstaller = user?.role === 'installer';
  const ordinaryPrice = isInstaller ? { $cond: [{ $gt: ['$installerPrice', 0] }, '$installerPrice', '$standardPrice'] } : approvedDealer
    ? { $ifNull: [{ $arrayElemAt: ['$_pricing.price', 0] }, { $cond: [{ $gt: ['$dealerPrice', 0] }, '$dealerPrice', '$standardPrice'] }] }
    : customerDealerPrices ? { $cond: [{ $gt: ['$dealerPrice', 0] }, '$dealerPrice', '$standardPrice'] } : '$standardPrice';
  pricingStages.push({ $set: { applicablePrice: dealerDiscountExpression(installerPriceExpression({ $cond: [
    { $gt: [{ $size: { $ifNull: ['$variants', []] } }, 0] },
    { $ifNull: [{ $min: { $map: { input: { $filter: { input: '$variants', as: 'option', cond: { $ne: ['$$option.isActive', false] } } }, as: 'option',
      in: isInstaller ? { $cond: [{ $gt: ['$$option.installerPrice', 0] }, '$$option.installerPrice', '$$option.standardPrice'] } : usesDealerPrices ? { $cond: [{ $gt: ['$$option.dealerPrice', 0] }, '$$option.dealerPrice', '$$option.standardPrice'] } : '$$option.standardPrice' } } }, 0] }, ordinaryPrice,
  ] }, installerPercent), discountPercent) } });

  if (query.inStock === 'true' || query.inStock === true) selections.push({ dimension: 'availability', condition: { stockLevel: { $gt: 0 } } });
  if (query.inStock === 'false' || query.inStock === false) selections.push({ dimension: 'availability', condition: { stockLevel: { $lte: 0 } } });
  const specs = readSpecificationSelections(query.specs);
  const selectedSpecKeys = [];
  for (const [key, values] of Object.entries(specs)) {
    if (values.length) {
      selectedSpecKeys.push(key.trim().toLowerCase());
      selections.push({ dimension: `spec:${key.trim().toLowerCase()}`, condition: { specifications: { $elemMatch: { key: new RegExp(`^${escapeRegex(key.trim())}$`, 'i'), value: { $in: values } } } } });
    }
  }
  if (query.availability) {
    const requested = splitFilterValues(query.availability);
    if (query.availability === 'none') selections.push({ dimension: 'availability', condition: { _id: { $exists: false } } });
    else if (requested.length && requested.length < 4) selections.push({ dimension: 'availability', condition: { $or: requested.map(status =>
      status === 'low-stock' ? { isLowStock: true } : { stockStatus: status }
    ) } });
  }
  if (query.minPrice !== undefined || query.maxPrice !== undefined) selections.push({ dimension: 'price', condition: { applicablePrice: {
    ...(query.minPrice !== undefined ? { $gte: Number(query.minPrice) } : {}),
    ...(query.maxPrice !== undefined ? { $lte: Number(query.maxPrice) } : {}),
  } } });
  const matchingStages = (exclude = () => false) => {
    const conditions = selections.filter(selection => !exclude(selection.dimension)).map(selection => selection.condition);
    return conditions.length ? [{ $match: { $and: conditions } }] : [];
  };
  const filtered = matchingStages();
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const sortField = ['standardPrice', 'dealerPrice'].includes(query.sortBy) ? 'applicablePrice'
    : query.sortBy === 'stockQuantity' ? 'stockLevel'
      : ['name', 'modelNumber', 'sku', 'createdAt', 'updatedAt', 'stockUpdatedAt'].includes(query.sortBy) ? query.sortBy : 'createdAt';
  // The dealer-price lookup is per document, so run it on the current page
  // only, unless a price filter or price sort needs it for every match.
  const priceNeededBeforePaging = sortField === 'applicablePrice' || query.minPrice !== undefined || query.maxPrice !== undefined;
  if (priceNeededBeforePaging) pipeline.push(...pricingStages);
  // The specs facet counts the unfiltered set, so extra filters can only move
  // ahead of $facet (where they can use indexes) when no facets are requested.
  const needsSearchContext = Boolean(searchTerm || options.searchWords);
  const facetFilters = includeFacets || needsSearchContext ? filtered : [];
  if (!includeFacets && !needsSearchContext) pipeline.push(...filtered);
  const sortStage = query.sortBy === 'stockUpdatedAt'
    ? { stockUpdatedAt: query.sortOrder === 'asc' ? 1 : -1, createdAt: -1, _id: 1 }
    : { [sortField]: query.sortOrder === 'asc' ? 1 : -1, _id: 1 };
  const resultFacets = {
    products: [
      ...facetFilters,
      ...(!query.sortBy || query.sortBy === 'categoryPriority'
        ? storefrontOrderingStages(categories)
        : [{ $sort: sortStage }]),
      { $skip: (page - 1) * limit },
      { $limit: limit },
      ...(priceNeededBeforePaging ? [] : pricingStages),
      { $set: { stockQuantity: '$stockLevel' } },
      { $unset: ['filterOptionIds', '_pricing', '_categoryPriority', '__v', 'priceHistory', 'variantImageAssets', ...INTERNAL_CATALOG_FIELDS] },
    ],
    total: [...facetFilters, { $count: 'count' }],
  };
  if (includeFacets || needsSearchContext) resultFacets.baseTotal = [{ $count: 'count' }];
  if (includeFacets) {
    // Options come from the complete search context and remain visible at zero matches.
    // Counts apply the other selections while omitting the option's own group.
    manualFilters.forEach((filter, index) => {
      resultFacets[`customCounts${index}`] = [
        ...matchingStages(dimension => dimension === `custom:${filter._id}`),
        { $unwind: '$filterOptionIds' },
        { $match: { filterOptionIds: { $in: filter.options.map(option => option._id) } } },
        { $group: { _id: '$filterOptionIds', count: { $sum: 1 } } },
      ];
    });
    resultFacets.specs = specificationCountStages;
    resultFacets.specCounts = [...filtered, ...specificationCountStages];
    selectedSpecKeys.forEach((key, index) => {
      resultFacets[`specCounts${index}`] = [...matchingStages(dimension => dimension === `spec:${key}`), ...specificationCountStages];
    });
    resultFacets.brands = [{ $match: { brandId: { $in: managedBrands.map(item => item._id) } } }, { $group: { _id: '$brandId', count: { $sum: 1 } } }];
    resultFacets.brandCounts = [...matchingStages(dimension => dimension === 'brand'), ...resultFacets.brands];
    resultFacets.availability = [...matchingStages(dimension => dimension === 'availability'), ...availabilityCountStages];
    resultFacets.categories = categoryMembershipStages;
    CATEGORY_FILTER_KEYS.forEach((key, index) => {
      resultFacets[`categoryCounts${index}`] = [...matchingStages(dimension => dimension === key || dimension === 'category'), ...categoryMembershipStages];
    });
  }
  const [result] = await Product.aggregate([...pipeline, { $facet: resultFacets }]);
  const universeCategoryCounts = rollupCategoryCounts(result.categories, categories);
  const categoryGroupCounts = categories.filter(category => universeCategoryCounts.has(String(category._id)))
    .map(category => ({ _id: category._id, count: universeCategoryCounts.get(String(category._id)) }));
  const categoryCountsByLevel = CATEGORY_FILTER_KEYS.map((_, index) => rollupCategoryCounts(result[`categoryCounts${index}`], categories));
  const categoryBrands = (result.brands || []).map(brand => ({ ...brand, count: (result.brandCounts || []).find(item => String(item._id) === String(brand._id))?.count || 0 }));

  // No exact matches for a search: retry once with spelling-corrected words,
  // each required to match, keeping every other filter. The response says so
  // via `searchMode` and `correctedSearch`.
  const exactTotal = result.total[0]?.count || 0;
  if (searchTerm && exactTotal === 0 && (result.baseTotal?.[0]?.count || 0) === 0 && !query.id && !options.ids) {
    const correctedWords = await correctSearchTerm(searchTerm);
    if (correctedWords) {
      const fuzzy = await getPublicProducts(query, user, { searchWords: correctedWords });
      if (fuzzy.pagination.total > 0 || fuzzy.searchContextTotal > 0) return { ...fuzzy, searchMode: 'fuzzy', correctedSearch: correctedWords.join(' ') };
    }
  }

  const availabilityCounts = result.availability || [];
  const byId = new Map(categories.map((category) => [String(category._id), category]));
  const productBrands = managedBrands;
  const cleanBrand = (brand) => {
    if (!brand) return brand;
    const raw = (brand.slug || '').toString().trim();
    const cleanSlug = (!raw || /https?:|\/|www\./i.test(raw)) ? slugify(brand.name) : slugify(raw);
    return {
      ...brand,
      slug: cleanSlug,
    };
  };
  const brandById = new Map(productBrands.map((brand) => [String(brand._id), cleanBrand(brand)]));
  const categoryPathFor = (categoryId) => {
    const slugs = [];
    const visited = new Set();
    let category = byId.get(String(categoryId));
    while (category && !visited.has(String(category._id))) {
      visited.add(String(category._id));
      slugs.unshift(category.slug);
      category = byId.get(String(category.parentId?._id || category.parentId || ''));
    }
    return slugs.length ? `/${slugs.join('/')}` : null;
  };
  const products = result.products.map((product) => {
    if (hasVariants(product)) {
      product.variants = activeVariants(product).map(option => {
        const row = { ...option, applicablePrice: applyDealerDiscount(applyInstallerPriceIncrease(isInstaller ? (option.installerPrice > 0 ? option.installerPrice : option.standardPrice) : usesDealerPrices && option.dealerPrice > 0 ? option.dealerPrice : option.standardPrice, installerPercent), discountPercent) };
        if (!isInstaller && user?.role !== 'admin') delete row.installerPrice;
        if (approvedDealer) row.dealerPrice = row.applicablePrice;
        else delete row.dealerPrice;
        return row;
      });
      product.hasVariants = true;
      product.stockQuantity = variantSummary(product.variants).availableStock;
      product.applicablePrice = product.variants.length ? Math.min(...product.variants.map(option => option.applicablePrice)) : 0;
    }
    if (!isInstaller && user?.role !== 'admin') delete product.installerPrice;
    if (approvedDealer) product.dealerPrice = product.applicablePrice;
    else delete product.dealerPrice;
    if (!pricesVisible) product = withoutStorefrontPrices(product);
    const specStockRaw = product.hasVariants ? undefined : product.specifications?.find((specification) => /^(stock|inventory)$/i.test(specification.key || ''))?.value;
    const specStock = specStockRaw !== undefined && !isNaN(Number(specStockRaw)) ? Number(specStockRaw) : null;
    const resolvedStock = (product.stockQuantity !== undefined && product.stockQuantity !== null && product.stockQuantity > 0)
      ? product.stockQuantity
      : (specStock !== null ? specStock : (product.stockQuantity || 0));
    const resolvedStatus = (resolvedStock === 0)
      ? 'out-of-stock'
      : (product.isLowStock === true ? 'low-stock' : 'in-stock');
    return {
      ...product,
      modelNumber: product.modelNumber || `VNX-${String(product._id).slice(-8).toUpperCase()}`,
      model: product.model || product.specifications?.find((specification) => specification.key?.trim().toLowerCase() === 'model')?.value || 'Standard Model',
      productUrl: product.productUrl || '',
      variant: product.variant || '',
      warranty: product.warranty === '1 Year ON-SITE / Direct Replacement Warranty' ? '' : (product.warranty || ''),
      specifications: (product.specifications || []).filter((specification) => !isInventorySpecification(specification.key)),
      availableStock: resolvedStock,
      stockQuantity: resolvedStock,
      stockStatus: resolvedStatus,
      categoryPath: categoryPathFor(product.categoryId),
      brand: brandById.get(String(product.brandId))?.name || '',
      brandId: brandById.get(String(product.brandId)) || null,
      categoryId: byId.get(String(product.categoryId)),
    };
  });
  // Include definitions from matching descendants on header/category pages too.
  // Keep hidden definitions so they cannot reappear as automatic spec filters.
  const definitionsByKey = new Map();
  const definitionCategoryIds = [...(requestedCategoryRecord ? [requestedCategoryRecord._id] : []), ...categoryGroupCounts.map(item => item._id)];
  for (const categoryId of definitionCategoryIds) {
    for (const definition of effectiveFilterDefinitions(categories, categoryId)) {
      definitionsByKey.set(definition.key.trim().toLowerCase(), definition);
    }
  }
  const configuredDefinitions = [...definitionsByKey.values()];
  const configuredByKey = new Map(configuredDefinitions.map((definition) => [definition.key.toLowerCase(), definition]));
  const specCountMaps = [result.specCounts || [], ...selectedSpecKeys.map((_, index) => result[`specCounts${index}`] || [])]
    .map(rows => new Map(rows.map(item => [JSON.stringify([item._id.key, item._id.value]), item.count])));
  const specMap = new Map();
  for (const spec of result.specs || []) {
    const rawKey = spec.key?.trim() || spec._id.key?.trim() || '';
    if (!rawKey || typeof spec._id.value !== 'string' || !spec._id.value.trim()) continue;
    if (isInventorySpecification(rawKey)) continue;
    if (/^(brand|manufacturer|model|model number|sku|warranty|country of origin|hsn|hsn code|stock|inventory|variant|highlight \d+|product url|information phone|dealer price|price|standard price)$/i.test(rawKey)) continue;

    const lowerKey = rawKey.toLowerCase();
    if (configuredByKey.get(lowerKey)?.isFilterable === false) continue;
    const isConfigured = configuredByKey.has(lowerKey);
    const definition = configuredByKey.get(lowerKey) || {
      key: rawKey,
      label: rawKey.charAt(0).toUpperCase() + rawKey.slice(1),
      inputType: 'multi-select',
      unit: '',
      options: [],
      isConfigured: false,
    };

    if (!specMap.has(definition.key)) {
      specMap.set(definition.key, {
        definition: { ...definition, isConfigured: Boolean(isConfigured) },
        values: [],
        totalCount: 0,
      });
    }
    const entry = specMap.get(definition.key);
    const selectedIndex = selectedSpecKeys.indexOf(lowerKey);
    const count = specCountMaps[selectedIndex + 1].get(JSON.stringify([lowerKey, spec._id.value])) || 0;
    entry.values.push({ val: spec._id.value, count });
    entry.totalCount += spec.count;
  }
  const sortedSpecs = [...specMap.values()]
    .filter(({ values }) => values.length > 0)
    .sort((a, b) => {
      // 1. Configured category definitions come first
      if (a.definition.isConfigured && !b.definition.isConfigured) return -1;
      if (!a.definition.isConfigured && b.definition.isConfigured) return 1;
      if (a.definition.sortOrder !== undefined && b.definition.sortOrder !== undefined) {
        if (a.definition.sortOrder !== b.definition.sortOrder) return a.definition.sortOrder - b.definition.sortOrder;
      }
      // 2. Prefer specs with more than 1 distinct value
      const aMultiple = a.values.length > 1 ? 1 : 0;
      const bMultiple = b.values.length > 1 ? 1 : 0;
      if (bMultiple !== aMultiple) return bMultiple - aMultiple;
      // 3. Prefer specs covering more distinct values or products
      if (b.values.length !== a.values.length) return b.values.length - a.values.length;
      return b.totalCount - a.totalCount;
    })
    .map(({ definition, values }) => ({
      key: definition.key,
      label: definition.label,
      inputType: definition.inputType,
      unit: definition.unit,
      values: definition.options?.length
        ? [...values].sort((a, b) => definition.options.indexOf(a.val) - definition.options.indexOf(b.val))
        : values.sort((a, b) => String(a.val).localeCompare(String(b.val), undefined, { numeric: true })),
    }));
  return {
    resolvedBrand: query.brandSlug && brand !== '__unknown_brand__' ? brand : null,
    searchContextTotal: result.baseTotal?.[0]?.count || 0,
    products, pagination: { page, limit, total: result.total[0]?.count || 0, totalPages: Math.ceil((result.total[0]?.count || 0) / limit) },
    facets: {
      categories: categoryGroupCounts.map((item) => {
        const cat = byId.get(String(item._id));
        return cat ? { _id: String(cat._id), name: cat.name, slug: cat.slug, parentId: cat.parentId?._id || cat.parentId || null, level: levels.get(String(cat._id)), count: categoryCountsByLevel[(levels.get(String(cat._id)) || 1) - 1].get(String(cat._id)) || 0, availableCount: item.count } : null;
      }).filter(Boolean),
      brands: categoryBrands.map((item) => ({ name: managedById.get(String(item._id)).name, count: item.count })).sort((a, b) => a.name.localeCompare(b.name)),
      availability: ['in-stock', 'low-stock', 'on-order', 'out-of-stock'].map((status) => ({
        status,
        count: availabilityCounts.find((item) => item._id === status)?.count || 0,
      })),
      specs: sortedSpecs,
      customFilters: includeFacets ? manualFilters.map((filter, index) => ({
        _id: String(filter._id), name: filter.name, type: filter.type,
        options: filter.options.map(option => ({ _id: String(option._id), label: option.label,
          count: (result[`customCounts${index}`] || []).find(item => String(item._id) === String(option._id))?.count || 0 })),
      })) : [],
    },
  };
};

export const getPublicProductById = async (id, user) => {
  const result = await getPublicProducts({ id, limit: 1, includeFacets: 'false' }, user);
  if (!result.products.length) throw new AppError('Product not found.', 404, 'NOT_FOUND');
  return result.products[0];
};

// Newest product from each root category's subtree, in root category order.
// Replaces one catalog request per root category on the storefront home page.
export const getCategoryHighlights = async (user, maxItems = 12) => {
  const categories = await getPublicCategories();
  const byId = new Map(categories.map((category) => [String(category._id), category]));
  const rootIdOf = (category) => {
    const visited = new Set();
    let current = category;
    while (current?.parentId && !visited.has(String(current._id))) {
      visited.add(String(current._id));
      current = byId.get(String(current.parentId._id || current.parentId));
    }
    return current ? String(current._id) : null;
  };
  const newestPerCategory = await Product.aggregate([
    { $match: { isActive: true, offerOnly: { $ne: true }, categoryId: { $in: categories.map((category) => category._id) } } },
    { $sort: { categoryId: 1, createdAt: -1, _id: 1 } },
    { $group: { _id: '$categoryId', productId: { $first: '$_id' }, createdAt: { $first: '$createdAt' } } },
  ]);
  const newestPerRoot = new Map();
  for (const row of newestPerCategory) {
    const rootId = rootIdOf(byId.get(String(row._id)));
    if (!rootId) continue;
    const current = newestPerRoot.get(rootId);
    const isNewer = !current || row.createdAt > current.createdAt
      || (row.createdAt?.getTime() === current.createdAt?.getTime() && String(row.productId) < String(current.productId));
    if (isNewer) newestPerRoot.set(rootId, row);
  }
  const orderedIds = categories
    .filter((category) => !category.parentId && newestPerRoot.has(String(category._id)))
    .map((category) => String(newestPerRoot.get(String(category._id)).productId))
    .slice(0, maxItems);
  if (!orderedIds.length) return [];
  const { products } = await getPublicProducts({ limit: orderedIds.length, includeFacets: 'false' }, user, { ids: orderedIds });
  const productById = new Map(products.map((product) => [String(product._id), product]));
  return orderedIds.map((id) => productById.get(id)).filter(Boolean);
};
