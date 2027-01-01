import api from './api';

export const plcService = {
  getHealth: () => api.get('/api/health'),
  getLive: () => api.get('/api/plc/live'),
  getStatus: () => api.get('/api/plc/status'),
  getHistory: (params = {}) => api.get('/api/plc/history', { params }),
  getStats: (params = {}) => api.get('/api/plc/stats', { params }),
  getVariables: () => api.get('/api/plc/variables'),
  getEvents: (limit = 40) => api.get('/api/plc/events', { params: { limit } }),

  /* Dynamic tag catalog & admin CRUD */
  getTags: () => api.get('/api/plc/tags'),
  createTag: (payload) => api.post('/api/plc/tags', payload),
  updateTag: (key, payload) =>
    api.put(`/api/plc/tags/${encodeURIComponent(key)}`, payload),
  toggleTag: (key, payload) =>
    api.patch(`/api/plc/tags/${encodeURIComponent(key)}/toggle`, payload),
  deleteTag: (key) => api.delete(`/api/plc/tags/${encodeURIComponent(key)}`),
  reloadTags: () => api.post('/api/plc/tags/reload'),
  getTagHistory: (params = {}) => api.get('/api/plc/tags/history', { params }),

  /* Admin auth */
  loginAdmin: (username, password) =>
    api.post('/api/auth/login', { username, password }),
  getAdminMe: () => api.get('/api/auth/me'),

  /* Legacy/sensor scale helpers */
  getSensorTags: (params = {}) => api.get('/api/plc/sensors/tags', { params }),
  getSensorsLive: () => api.get('/api/plc/sensors/live'),
  getSensorsHistory: (params = {}) => api.get('/api/plc/sensors/history', { params }),
  getSensorScales: () => api.get('/api/plc/sensors/scales'),
  updateSensorScale: (payload) => api.put('/api/plc/sensors/scales', payload),
  resetSensorScale: (tag) =>
    api.delete(`/api/plc/sensors/scales/${encodeURIComponent(tag)}`),
};
