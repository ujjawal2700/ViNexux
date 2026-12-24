import { afterEach, expect, jest, test } from '@jest/globals';
import { Category } from '../../backend/src/models/Category.js';
import { categoryService } from '../../backend/src/services/category.service.js';
import { createCategorySchema, updateCategorySchema } from '../../backend/src/validators/category.validator.js';
import { isAssetReferenced } from '../../backend/src/services/storage/assetCleanup.js';

afterEach(() => jest.restoreAllMocks());

test('creates a category with a distinct icon and department banner', async () => {
  jest.spyOn(Category, 'findOne').mockReturnValue({ select: () => ({ lean: async () => null }) });
  const create = jest.spyOn(Category, 'create').mockImplementation(async value => value);
  const category = await categoryService.createCategory({ name: 'Router', categoryType: 'header', icon: '/router.svg', image: '/banner.jpg' });
  expect(create).toHaveBeenCalled();
  expect(category).toMatchObject({ icon: '/router.svg', image: '/banner.jpg', slug: 'router' });
});

test('can replace and restore the icon without changing the department banner', async () => {
  const category = { icon: '/old.svg', image: '/banner.jpg', save: jest.fn().mockResolvedValue(undefined) };
  jest.spyOn(Category, 'findById').mockResolvedValue(category);
  await categoryService.updateCategory('507f1f77bcf86cd799439011', { icon: '/new.svg' });
  expect(category.icon).toBe('/new.svg');
  await categoryService.updateCategory('507f1f77bcf86cd799439011', { icon: '' });
  expect(category.icon).toBe('');
  expect(category.image).toBe('/banner.jpg');
  expect(category.save).toHaveBeenCalledTimes(2);
});

test('validates icon URLs and accepts restoring the default', () => {
  expect(createCategorySchema.body.parse({ name: 'Router', icon: 'https://example.com/router.png' }).icon).toBe('https://example.com/router.png');
  expect(updateCategorySchema.body.parse({ icon: '' }).icon).toBe('');
  for (const icon of ['javascript:alert(1)', 'data:image/svg+xml,test', '//example.com/icon.svg']) {
    expect(updateCategorySchema.body.safeParse({ icon }).success).toBe(false);
  }
});

test('storage clean-up keeps files used as a category icon or banner', async () => {
  const used = { icon: 'https://example.com/icon.svg', image: 'https://example.com/banner.jpg' };
  const mongoose = Category.base;
  for (const model of Object.values(mongoose.models)) jest.spyOn(model, 'exists').mockResolvedValue(null);
  Category.exists.mockImplementation(async query => query.$or?.some(rule => Object.entries(rule).some(([field, value]) => used[field] === value)) ? { _id: 1 } : null);
  expect(await isAssetReferenced({ publicId: 'icon', url: used.icon })).toBe(true);
  expect(await isAssetReferenced({ publicId: 'banner', url: used.image })).toBe(true);
  expect(await isAssetReferenced({ publicId: 'old', url: 'https://example.com/replaced.svg' })).toBe(false);
});
