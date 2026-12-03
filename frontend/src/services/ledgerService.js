import api from '../api/axios';
const read = async (path, params = {}, signal) => (await api.get(`/admin/ledger${path}`, { params, signal, skipGlobalLoader: true })).data.data;
export default {
  accounts: (params, signal) => read('/accounts', params, signal),
  account: (id, params, signal) => read(`/accounts/${id}`, params, signal),
  bills: (id, params, signal) => read(`/accounts/${id}/bills`, params, signal),
  createEntry: async (id, data) => (await api.post(`/admin/ledger/accounts/${id}/entries`, data)).data.data,
  exportAccounts: params => api.get('/admin/ledger/accounts/export', { params, responseType: 'blob' }),
  exportStatement: (id, params) => api.get(`/admin/ledger/accounts/${id}/statement`, { params, responseType: 'blob' }),
};
