import { brandNameReplacer } from '../../../shared/brandName.js';

/** Writes the shop's name one way in content saved before the format was fixed. */
export const brandNames = (_req, res, next) => {
  res.json = body => res.type('json').send(JSON.stringify(body, brandNameReplacer));
  next();
};
