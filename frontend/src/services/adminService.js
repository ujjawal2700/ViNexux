import { LOTTIE_CONTENT_TYPE } from '../../../shared/topLineAnimation.js';
import apiClient from '../api/axios';

export const adminService = {
  async getReportOptions(search = '') { return (await apiClient.get('/admin/reports/options', { params: { search } })).data; },
  async getDetailedReport(params, options = {}) {
    return (await apiClient.get('/admin/reports/detailed', { ...options, params })).data;
  },
  async exportDetailedReport(params) {
    return apiClient.get('/admin/reports/detailed/export', { params, responseType: 'blob' });
  },
  // --- DASHBOARD ---
  /**
   * Fetch aggregate admin dashboard counters.
   */
  async getDashboardSummary(options = {}) {
    const response = await apiClient.get('/admin/dashboard', options);
    return response.data;
  },

  // --- CATEGORY MANAGEMENT ---
  /**
   * Fetch paginated category list with optional parentId/isActive filters.
   */
  async getCategories(params = {}) {
    const response = await apiClient.get('/admin/categories', { params });
    return response.data;
  },

  /**
   * Create a new product category.
   */
  async createCategory(categoryData) {
    const response = await apiClient.post('/admin/categories', categoryData);
    return response.data;
  },

  /**
   * Get category details by ID.
   */
  async getCategoryById(id) {
    const response = await apiClient.get(`/admin/categories/${id}`);
    return response.data;
  },

  /**
   * Update existing category.
   */
  async updateCategory(id, categoryData) {
    const response = await apiClient.put(`/admin/categories/${id}`, categoryData);
    return response.data;
  },

  /**
   * Deactivate/delete category.
   */
  async deleteCategory(id) {
    const response = await apiClient.delete(`/admin/categories/${id}`);
    return response.data;
  },

  async getProductPositioning() {
    const response = await apiClient.get('/admin/products/positioning');
    return response.data;
  },
  async updateProductPositioning(id, productPriority) {
    const response = await apiClient.put(`/admin/products/positioning/${id}`, { productPriority });
    return response.data;
  },

  // --- PRODUCT MANAGEMENT ---
  async getProductSheet() {
    return (await apiClient.get('/admin/products/google-sheet')).data;
  },
  async initializeProductSheet(spreadsheetUrl) {
    return (await apiClient.post('/admin/products/google-sheet/initialize', { spreadsheetUrl }, { timeout: 600000 })).data;
  },
  async syncProductSheet() {
    return (await apiClient.post('/admin/products/google-sheet/sync', {}, { timeout: 600000 })).data;
  },

  async downloadProductImportTemplate() {
    const response = await apiClient.get('/admin/products/import/template', { responseType: 'blob' });
    return response.data;
  },

  async previewProductImport(workbook, imagesZip) {
    const formData = new FormData();
    formData.append('workbook', workbook);
    if (imagesZip) formData.append('imagesZip', imagesZip);
    const response = await apiClient.post('/admin/products/import/preview', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
    return response.data;
  },

  async commitProductImport(workbook, imagesZip) {
    const formData = new FormData();
    formData.append('workbook', workbook);
    if (imagesZip) formData.append('imagesZip', imagesZip);
    const response = await apiClient.post('/admin/products/import/commit', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
    return response.data;
  },

  /**
   * Fetch paginated product catalog for admin with search & filters.
   */
  async getProducts(params = {}) {
    const response = await apiClient.get('/admin/products', { params });
    return response.data;
  },

  async searchStockProducts(params = {}, config = {}) {
    const response = await apiClient.get('/admin/products/stock-search', { ...config, params });
    return response.data;
  },

  async addProductStock(id, quantity, operation = 'add', variantId) {
    const response = await apiClient.post(`/admin/products/${id}/stock`, { quantity, operation, ...(variantId ? { variantId } : {}) });
    return response.data;
  },

  async permanentlyDeleteProduct(id) {
    const response = await apiClient.delete(`/admin/products/${id}/permanent`);
    return response.data;
  },

  /** Create an inactive catalog copy with new unique identifiers. */
  async duplicateProduct(id) {
    return (await apiClient.post(`/admin/products/${id}/duplicate`)).data;
  },

  /** Create a new product entry. */
  async createProduct(productData) {
    const response = await apiClient.post('/admin/products', productData);
    return response.data;
  },

  /**
   * Get product detail by ID.
   */
  async getProductById(id) {
    const response = await apiClient.get(`/admin/products/${id}`);
    return response.data;
  },

  /**
   * Update existing product entry.
   */
  async updateProduct(id, productData) {
    const response = await apiClient.put(`/admin/products/${id}`, productData);
    return response.data;
  },

  /**
   * Deactivate product entry.
   */
  async deleteProduct(id) {
    const response = await apiClient.delete(`/admin/products/${id}`);
    return response.data;
  },

  /**
   * Upload image to product gallery.
   */
  async uploadProductImage(id, file, altText = '', forVariant = false) {
    const formData = new FormData();
    formData.append('file', file);
    if (forVariant) formData.append('forVariant', 'true');
    if (altText) {
      formData.append('altText', altText);
    }

    const response = await apiClient.post(`/admin/products/${id}/images`, formData);
    return response.data;
  },

  /**
   * Permanently delete a gallery image from the product and from storage.
   * Older images have no publicId, so those are identified by their URL.
   */
  async deleteProductImage(id, image) {
    const response = await apiClient.delete(`/admin/products/${id}/images`, { params: { publicId: image.publicId || image.url } });
    return response.data;
  },


  /**
   * DEV/ADMIN: Bulk seed test stock quantities on all laptop products.
   */
  async seedTestStockQuantities() {
    const response = await apiClient.post('/admin/products/dev/seed-stock');
    return response.data;
  },
  async uploadBrandLogo(file) {
    const formData = new FormData();
    formData.append('file', file);
    const response = await apiClient.post('/admin/brands/logo', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  async uploadCategoryImage(file) {
    const formData = new FormData();
    formData.append('file', file);
    return (await apiClient.post('/admin/categories/image', formData)).data;
  },

  async uploadPromoDraftImage(file) {
    const formData = new FormData();
    formData.append('file', file);
    return (await apiClient.post('/admin/cms/promotional-banners/images', formData)).data;
  },

  async deletePromoDraftImage(publicId) {
    return (await apiClient.delete('/admin/cms/promotional-banners/images', { data: { publicId } })).data;
  },

  async uploadCmsImage(file, folder = 'vinexus/banners') {
    const formData = new FormData();
    formData.append('image', file);
    formData.append('folder', folder);
    formData.append('category', 'cms');
    const response = await apiClient.post('/admin/upload/image', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  async deleteStoredImage(publicId) {
    const response = await apiClient.delete('/admin/upload/image', { data: { publicId } });
    return response.data;
  },

  async getBrandsAdmin() {
    const response = await apiClient.get('/admin/brands');
    return response.data;
  },
  async createBrandAdmin(data) {
    const response = await apiClient.post('/admin/brands', data);
    return response.data;
  },
  async syncBrandsFromProducts() {
    const response = await apiClient.post('/admin/brands/sync-from-products');
    return response.data;
  },
  async updateBrandAdmin(id, data) {
    const response = await apiClient.put(`/admin/brands/${id}`, data);
    return response.data;
  },
  async deleteBrandAdmin(id) {
    const response = await apiClient.delete(`/admin/brands/${id}`);
    return response.data;
  },

  // --- DEALER & KYC MANAGEMENT ---
  /**
   * Fetch paginated dealer accounts & KYC status list.
   */
  async getDealers(params = {}, options = {}) {
    const response = await apiClient.get('/admin/dealers', { ...options, params });
    return response.data;
  },

  /**
   * Get full dealer profile inspection details by ID.
   */
  async getDealerById(id) {
    const response = await apiClient.get(`/admin/dealers/${id}`);
    return response.data;
  },

  /**
   * Approve dealer KYC submission & unlock wholesale pricing.
   */
  async approveDealerKyc(id, pricing = {}) {
    const response = await apiClient.put(`/admin/dealers/${id}/kyc/approve`, pricing);
    return response.data;
  },

  /**
   * Reject dealer KYC submission with mandatory rejection reason.
   */
  async rejectDealerKyc(id, rejectionReason) {
    const response = await apiClient.put(`/admin/dealers/${id}/kyc/reject`, { rejectionReason });
    return response.data;
  },

  /**
   * Revoke approved dealer status.
   */
  async revokeDealer(id, reason = '') {
    const response = await apiClient.put(`/admin/dealers/${id}/revoke`, { reason, rejectionReason: reason });
    return response.data;
  },

  // --- ENQUIRY / LEAD MANAGEMENT ---
  /**
   * Fetch paginated enquiries/leads list with search and filters.
   */
  async getEnquiries(params = {}, options = {}) {
    const response = await apiClient.get(params.recordKind === 'order' ? '/admin/orders' : '/admin/enquiries', { ...options, params });
    return response.data;
  },

  /**
   * Get single enquiry details by ID.
   */
  async getEnquiryById(id, options = {}) {
    const response = await apiClient.get(`/admin/enquiries/${id}`, options);
    return response.data;
  },

  /**
   * Update enquiry status, append internal admin note, or assign admin owner.
   */
  async uploadOrderDocument(id,kind,file,productIds=[]) { const data=new FormData();data.append('file',file);data.append('productIds',JSON.stringify(productIds));return (await apiClient.post(`/admin/enquiries/${id}/documents/${kind}`,data)).data; },
  async removeOrderDocument(id,documentId) {return (await apiClient.delete(`/admin/enquiries/${id}/documents/${documentId}`)).data;},
  async downloadOrderDocument(id,documentId) {return (await apiClient.get(`/admin/enquiries/${id}/documents/${documentId}`,{responseType:'blob'})).data;},
  async saveOrderDispatch(id,data) {return (await apiClient.put(`/admin/enquiries/${id}/dispatch`,data)).data;},
  async updateEnquiryStatus(id, updateData) {
    const response = await apiClient.put(`/admin/enquiries/${id}`, updateData);
    return response.data;
  },

  /**
   * Trigger manual Google Sheet sync for enquiry.
   */
  async syncGoogleSheet(id) {
    const response = await apiClient.post(`/admin/enquiries/${id}/sync-google-sheet`);
    return response.data;
  },

  /**
   * Trigger manual WhatsApp notification resend for enquiry.
   */
  async resendWhatsApp(id) {
    const response = await apiClient.post(`/admin/enquiries/${id}/resend-whatsapp`);
    return response.data;
  },

  // --- CUSTOMER MANAGEMENT ---
  /**
   * Fetch paginated customer accounts list (role: customer).
   */
  async getCustomers(params = {}) {
    const response = await apiClient.get('/admin/customers', { params });
    return response.data;
  },

  /**
   * Get single customer details by ID.
   */
  async getCustomerById(id) {
    const response = await apiClient.get(`/admin/customers/${id}`);
    return response.data;
  },

  /**
   * Update customer account status (active/blocked/pending).
   */
  async updateCustomerStatus(id, accountStatus) {
    const response = await apiClient.put(`/admin/customers/${id}/status`, { accountStatus, status: accountStatus });
    return response.data;
  },

  // --- SESSION MANAGEMENT ---
  /**
   * Fetch paginated active/revoked user sessions directory.
   */
  async getSessions(params = {}) {
    const response = await apiClient.get('/admin/sessions', { params });
    return response.data;
  },

  /**
   * Get single session details by ID or sessionId.
   */
  async getSessionById(id) {
    const response = await apiClient.get(`/admin/sessions/${id}`);
    return response.data;
  },

  /**
   * Force terminate/revoke an active user session.
   */
  async revokeSession(id) {
    const response = await apiClient.put(`/admin/sessions/${id}/revoke`);
    return response.data;
  },

  /**
   * Delete a revoked or expired user session from audit directory.
   */
  async deleteSession(id) {
    const response = await apiClient.delete(`/admin/sessions/${id}`);
    return response.data;
  },

  // --- CMS MANAGEMENT ---
  // Promotional Banners
  async getPromoBannersAdmin() {
    const response = await apiClient.get('/admin/cms/promotional-banners');
    return response.data;
  },

  async getPromoBannerByIdAdmin(id) {
    const response = await apiClient.get(`/admin/cms/promotional-banners/${id}`);
    return response.data;
  },

  async createPromoBannerAdmin(promoData) {
    const response = await apiClient.post('/admin/cms/promotional-banners', promoData);
    return response.data;
  },

  async updatePromoBannerAdmin(id, promoData) {
    const response = await apiClient.put(`/admin/cms/promotional-banners/${id}`, promoData);
    return response.data;
  },

  async deletePromoBannerAdmin(id) {
    const response = await apiClient.delete(`/admin/cms/promotional-banners/${id}`);
    return response.data;
  },

  async uploadPromoBannerImageAdmin(id, file) {
    const formData = new FormData();
    formData.append('file', file);
    const response = await apiClient.post(`/admin/cms/promotional-banners/${id}/image`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  // Static CMS Pages
  async getCmsPagesAdmin(params = {}) {
    const response = await apiClient.get('/admin/cms/pages', { params });
    return response.data;
  },

  async getCmsPageByIdAdmin(id) {
    const response = await apiClient.get(`/admin/cms/pages/${id}`);
    return response.data;
  },

  async createCmsPageAdmin(pageData) {
    const response = await apiClient.post('/admin/cms/pages', pageData);
    return response.data;
  },

  async updateCmsPageAdmin(id, pageData) {
    const response = await apiClient.put(`/admin/cms/pages/${id}`, pageData);
    return response.data;
  },

  async deleteCmsPageAdmin(id) {
    const response = await apiClient.delete(`/admin/cms/pages/${id}`);
    return response.data;
  },

  // Trust Badges
  async getTrustBadgesAdmin() {
    const response = await apiClient.get('/admin/cms/trust-badges');
    return response.data;
  },

  async getTrustBadgeByIdAdmin(id) {
    const response = await apiClient.get(`/admin/cms/trust-badges/${id}`);
    return response.data;
  },

  async createTrustBadgeAdmin(badgeData) {
    const response = await apiClient.post('/admin/cms/trust-badges', badgeData);
    return response.data;
  },

  async updateTrustBadgeAdmin(id, badgeData) {
    const response = await apiClient.put(`/admin/cms/trust-badges/${id}`, badgeData);
    return response.data;
  },

  async deleteTrustBadgeAdmin(id) {
    const response = await apiClient.delete(`/admin/cms/trust-badges/${id}`);
    return response.data;
  },

  async uploadTrustBadgeIconAdmin(id, file) {
    const formData = new FormData();
    formData.append('file', file);
    const response = await apiClient.post(`/admin/cms/trust-badges/${id}/image`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  // Footer Content
  async getFooterContentAdmin() {
    const response = await apiClient.get('/admin/cms/footer-content');
    return response.data;
  },

  async updateFooterContentAdmin(footerData) {
    const response = await apiClient.put('/admin/cms/footer-content', footerData);
    return response.data;
  },

  async getTopLineAdmin() { return (await apiClient.get('/admin/cms/top-line')).data; },

  async uploadTopLineAnimation(animation) { return (await apiClient.post('/admin/cms/top-line/animations', JSON.stringify(animation), { headers: { 'Content-Type': LOTTIE_CONTENT_TYPE } })).data; },

  async updateTopLineAdmin(topLine) { return (await apiClient.put('/admin/cms/top-line', topLine)).data; },

  async getWebsiteSettingsAdmin() {
    const response = await apiClient.get('/admin/cms/website-settings');
    return response.data;
  },

  async updateWebsiteSettingsAdmin(settings) {
    const response = await apiClient.put('/admin/cms/website-settings', settings);
    return response.data;
  },

  async uploadWebsiteAssetAdmin(field, file) {
    const formData = new FormData();
    formData.append('file', file);
    const response = await apiClient.post(`/admin/cms/website-settings/${field}/image`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      loadingMessage: 'Uploading website image...',
    });
    return response.data;
  },

  // --- REPORTS & ANALYTICS ---
  async getReportSummary() {
    const response = await apiClient.get('/admin/reports/summary');
    return response.data;
  },

  async getEnquiryReport(params = {}) {
    const response = await apiClient.get('/admin/reports/enquiries', { params });
    return response.data;
  },

  async getDealerReport(params = {}) {
    const response = await apiClient.get('/admin/reports/dealers', { params });
    return response.data;
  },

  async getCustomerReport(params = {}) {
    const response = await apiClient.get('/admin/reports/customers', { params });
    return response.data;
  },
};

export default adminService;
