export const BRAND_NAME = 'VI Nexus';

// Matches the name in prose only. Web addresses, emails, file names, storage
// folders and lowercase identifiers such as a "vinexus" slug stay unchanged.
const WRITTEN_NAME = /(?<![\w@./:#-])vi(\s*)nexus(?![\w@/]|[.-]\w)/gi;
const ADDRESS = /^(?:https?:|mailto:|tel:|data:|\/)/i;

export const brandName = value => typeof value !== 'string' || !/nexus/i.test(value) || ADDRESS.test(value) ? value
  : value.replace(WRITTEN_NAME, (match, space) => space || match !== match.toLowerCase() ? BRAND_NAME : match);

// The registered bank account holder must match the bank's own records.
export const brandNameReplacer = (key, value) => ['accountName', 'accountHolder'].includes(key) ? value : brandName(value);
