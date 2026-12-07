import { Product } from '../models/Product.js';
import { AppError } from '../utils/AppError.js';
import { activeVariants, hasVariants, selectedVariantProduct, productLineKey } from '../../../shared/productVariants.js';

export const posCatalogRows = products => products.flatMap(product => hasVariants(product)
  ? activeVariants(product).map(option => ({ ...selectedVariantProduct(product, option._id), dealerPrice: option.dealerPrice > 0 ? option.dealerPrice : option.standardPrice, lineKey: productLineKey(product._id, option._id) })) : [product]);
const selectedFields = 'name sku modelNumber hsnCode standardPrice dealerPrice stockQuantity images specifications variants';
const escaped = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ambiguous = () => new AppError('This code matches more than one product or variant. Search and select the correct product manually.', 409, 'POS_SCAN_AMBIGUOUS');

export const posCatalogService = {
  async scan(code) {
    const exact = new RegExp(`^${escaped(code)}$`, 'i');
    // Prefer an exact SKU over a model number; never use a partial search or
    // whichever catalogue item happens to be first in a limited search page.
    for (const field of ['sku', 'modelNumber']) {
      const products = await Product.find({ isActive: true, $or: [{ [field]: exact }, { [`variants.${field}`]: exact }] })
        .select(selectedFields).limit(101).lean();
      if (products.length > 100) throw ambiguous();
      const matches = posCatalogRows(products).filter(row => String(row[field] || '').toLowerCase() === code.toLowerCase());
      if (matches.length > 1) throw ambiguous();
      if (matches.length === 1) {
        if (matches[0].stockQuantity < 1) throw new AppError(`${matches[0].name} is out of stock.`, 409, 'OUT_OF_STOCK');
        return { product: matches[0] };
      }
    }
    throw new AppError('No product matches this scanned code. Check its saved SKU or model number, or select the product manually.', 404, 'POS_SCAN_NOT_FOUND');
  },
};
