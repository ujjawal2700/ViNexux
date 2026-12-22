/** Keep the legal/contact name separate from a dealer's primary business identity.
 * Snapshots preserve the firm on historical records; populated profiles fill in older records.
 */
export function accountIdentity(record = {}) {
  const user = record.userId && typeof record.userId === 'object' ? record.userId : record;
  const profile = user.dealerProfileId && typeof user.dealerProfileId === 'object' ? user.dealerProfileId : user.dealerProfile;
  const dealer = (record.userType || record.creatorRole || user.role) === 'dealer';
  const contact = record.contactName || record.customer?.contactName || user.fullName || user.name || record.customer?.name || 'Customer';
  const firm = dealer ? record.companyName || record.customer?.companyName || profile?.companyName || user.companyName : '';
  const primary = firm?.trim() || contact;
  const secondary = firm && contact !== primary ? contact : '';
  return { primary, secondary, label: secondary ? `${primary} · ${secondary}` : primary };
}
