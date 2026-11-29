export const categoryParentId = category => String(category?.parentId?._id || category?.parentId || '');

// Existing categories infer their tier from ancestry. An explicit sub type also
// supports subcategories placed directly under a header, without a main category.
export function categoryTypeOf(category, categories = []) {
  if (!categoryParentId(category)) return 'header';
  if (category.categoryType === 'sub') return 'sub';
  const parent = categories.find(item => String(item._id) === categoryParentId(category));
  return parent && categoryParentId(parent) ? 'sub' : 'main';
}
