import api from './api';

export const configService = {
  getConfig: () => api.get('/api/config'),
  getAllItems: (includeDeleted = true) =>
    api.get('/api/config/items', { params: { includeDeleted } }),
  createItem: (payload) => api.post('/api/config/items', payload),
  updateItem: (id, payload) =>
    api.put(`/api/config/items/${encodeURIComponent(id)}`, payload),
  deleteItem: (id) => api.delete(`/api/config/items/${encodeURIComponent(id)}`),
  restoreItems: () => api.post('/api/config/items/restore'),
  createRule: (payload) => api.post('/api/config/rules', payload),
  updateRule: (id, payload) =>
    api.put(`/api/config/rules/${encodeURIComponent(id)}`, payload),
  deleteRule: (id) => api.delete(`/api/config/rules/${encodeURIComponent(id)}`),
  setPrimaryRule: (id) =>
    api.patch(`/api/config/rules/${encodeURIComponent(id)}/primary`),
  createShift: (payload) => api.post('/api/config/shifts', payload),
  updateShifts: (shifts) => api.put('/api/config/shifts', { shifts }),
  deleteShift: (id) => api.delete(`/api/config/shifts/${encodeURIComponent(id)}`),
  createUnit: (payload) => api.post('/api/config/units', payload),
  updateUnit: (id, payload) =>
    api.put(`/api/config/units/${encodeURIComponent(id)}`, payload),
  deleteUnit: (id) => api.delete(`/api/config/units/${encodeURIComponent(id)}`),
  updateRate: (key, rate) =>
    api.put(`/api/config/rates/${encodeURIComponent(key)}`, { rate }),
};
