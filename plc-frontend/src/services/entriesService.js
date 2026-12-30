import api from './api';

export const entriesService = {
  getEntries: (params = {}) => api.get('/api/entries', { params }),
  createEntries: (payload) => api.post('/api/entries', payload),
  updateEntry: (id, payload) =>
    api.put(`/api/entries/${encodeURIComponent(id)}`, payload),
  deleteEntry: (id) => api.delete(`/api/entries/${encodeURIComponent(id)}`),
  deleteAllEntries: () => api.delete('/api/entries'),
  getQuickEntries: (params = {}) => api.get('/api/entries/quick', { params }),
  createQuickEntry: (payload) => api.post('/api/entries/quick', payload),
  deleteQuickEntry: (id) =>
    api.delete(`/api/entries/quick/${encodeURIComponent(id)}`),
  deleteAllQuickEntries: () => api.delete('/api/entries/quick'),
};
