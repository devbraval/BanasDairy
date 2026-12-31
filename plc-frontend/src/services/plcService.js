import api from './api';

export const plcService = {
  getHealth: () => api.get('/api/health'),
  getLive: () => api.get('/api/plc/live'),
  getStatus: () => api.get('/api/plc/status'),
  getHistory: (params = {}) => api.get('/api/plc/history', { params }),
  getStats: (params = {}) => api.get('/api/plc/stats', { params }),
  getVariables: () => api.get('/api/plc/variables'),
  getEvents: (limit = 40) => api.get('/api/plc/events', { params: { limit } }),
  getSensorTags: (params = {}) => api.get('/api/plc/sensors/tags', { params }),
  getSensorsLive: () => api.get('/api/plc/sensors/live'),
  getSensorsHistory: (params = {}) => api.get('/api/plc/sensors/history', { params }),
  getSensorScales: () => api.get('/api/plc/sensors/scales'),
  updateSensorScale: (payload) => api.put('/api/plc/sensors/scales', payload),
  resetSensorScale: (tag) => api.delete(`/api/plc/sensors/scales/${encodeURIComponent(tag)}`),
};
