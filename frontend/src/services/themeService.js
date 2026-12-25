import api from '../api/axios';
import { LOTTIE_CONTENT_TYPE } from '../../../shared/topLineAnimation.js';
const base = '/admin/cms/themes';
const unwrap = response => response.data.data;
export const themeService = {
  public: () => api.get('/content/theme', { skipGlobalLoader: true, timeout: 3000 }).then(unwrap),
  list: () => api.get(base).then(unwrap),
  get: id => api.get(`${base}/${id}`).then(unwrap),
  create: data => api.post(base, data).then(unwrap),
  save: (id, data) => api.put(`${base}/${id}`, data).then(unwrap),
  remove: (id, revision) => api.delete(`${base}/${id}`, { data: { revision } }).then(unwrap),
  action: (id, action, revision) => api.post(`${base}/${id}/${action}`, { revision }).then(unwrap),
  turnOff: () => api.post(`${base}/turn-off`, {}).then(unwrap),
  uploadAnimation: data => api.post(`${base}/animations`, JSON.stringify(data), { headers: { 'Content-Type': LOTTIE_CONTENT_TYPE } }).then(unwrap),
  upload: (id, slot, file) => { const body = new FormData(); body.append('file', file); return api.post(`${base}/${id}/assets/${slot}`, body, { headers: { 'Content-Type': 'multipart/form-data' } }).then(unwrap); },
};
