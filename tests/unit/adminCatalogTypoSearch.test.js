import { afterEach, expect, jest, test } from '@jest/globals';
import { Product } from '../../backend/src/models/Product.js';
import { Category } from '../../backend/src/models/Category.js';
import productService from '../../backend/src/services/product.service.js';
const product = { _id: '507f1f77bcf86cd799439011', name: 'Security Camera', modelNumber: 'CAM-4MP', sku: 'CAM-01', isActive: false };
const query = value => ({ populate() { return this; }, select() { return this; }, sort() { return this; }, skip() { return this; }, limit() { return this; }, lean: async () => value });
afterEach(() => jest.restoreAllMocks());
test('admin typo fallback retains filters and returns the correct pagination total', async () => {
  jest.spyOn(Category, 'find').mockReturnValue(query([]));
  const find = jest.spyOn(Product, 'find').mockReturnValueOnce(query([])).mockReturnValueOnce(query([product])).mockReturnValueOnce(query([product]));
  jest.spyOn(Product, 'countDocuments').mockResolvedValue(0);
  const result = await productService.getProducts({ search: 'camrea', isActive: 'false', lowStock: true, brand: 'ACME', page: 1, limit: 10 });
  expect(result).toMatchObject({ searchMode: 'fuzzy', products: [product], pagination: { total: 1, totalPages: 1 } });
  const candidateFilter = find.mock.calls[1][0], finalFilter = find.mock.calls[2][0];
  expect(candidateFilter).toMatchObject({ isActive: false, $and: [expect.objectContaining({ $or: expect.any(Array) }), { isLowStock: true }] });
  expect(finalFilter).toMatchObject({ ...candidateFilter, _id: { $in: [product._id] } });
});
test('literal matches win without scanning the whole catalog', async () => {
  jest.spyOn(Category, 'find').mockReturnValue(query([]));
  const find = jest.spyOn(Product, 'find').mockReturnValue(query([product]));
  jest.spyOn(Product, 'countDocuments').mockResolvedValue(1);
  expect((await productService.getProducts({ search: 'Camera' })).searchMode).toBe('exact');
  expect(find).toHaveBeenCalledTimes(1);
});
test('unrelated search terms do not return arbitrary products', async () => {
  jest.spyOn(Category, 'find').mockReturnValue(query([]));
  jest.spyOn(Product, 'find').mockReturnValueOnce(query([])).mockReturnValueOnce(query([product]));
  jest.spyOn(Product, 'countDocuments').mockResolvedValue(0);
  expect(await productService.getProducts({ search: 'refrigerator' })).toMatchObject({ searchMode: 'exact', products: [], pagination: { total: 0 } });
});
