import apiClient from '../api/axios';

export const dealerService = {
  async resubmitKyc() { return (await apiClient.post('/dealers/kyc/resubmit')).data; },
  async getApplication() { return (await apiClient.get('/dealers/application', { skipGlobalLoader: true })).data; },
  async saveApplication(data) { return (await apiClient.put('/dealers/application', data)).data; },
  async uploadApplicationDocument(type, file) {
    const data = new FormData(); data.append('file', file);
    return (await apiClient.post(`/dealers/application/documents/${type}`, data, { headers: { 'Content-Type': 'multipart/form-data' } })).data;
  },
  async submitApplication() { return (await apiClient.post('/dealers/application/submit')).data; },
  /**
   * Fetch authenticated dealer's profile and KYC document details.
   */
  async getDealerProfile() {
    const response = await apiClient.get('/dealers/profile');
    return response.data;
  },

  /**
   * Create a new dealer profile.
   * @param {Object} data - Dealer business, KYC, contact, and office-location details.
   */
  async createDealerProfile(data) {
    const response = await apiClient.post('/dealers/profile', data);
    return response.data;
  },

  /**
   * Update existing dealer profile.
   * @param {Object} data - Updated dealer business, KYC, contact, and office-location details.
   */
  async updateDealerProfile(data) {
    const response = await apiClient.put('/dealers/profile', data);
    return response.data;
  },

  /**
   * Upload a KYC document (GST, PAN, or Aadhaar).
   * @param {string} type - 'gst' | 'pan' | 'aadhaar-front' | 'aadhaar-back' | 'aadhaar'
   * @param {File} file - File object
   */
  async uploadKycDocument(type, file) {
    const formData = new FormData();
    formData.append('type', type);
    formData.append('file', file);

    const response = await apiClient.post('/dealers/kyc/documents', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },

  /**
   * Delete a uploaded KYC document by type.
   * @param {string} type - 'gst' | 'pan' | 'aadhaar-front' | 'aadhaar-back' | 'aadhaar'
   */
  async deleteKycDocument(type) {
    const response = await apiClient.delete(`/dealers/kyc/documents/${type}`);
    return response.data;
  },
};

export default dealerService;
