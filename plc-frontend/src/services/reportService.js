import api from './api';

export const reportService = {
  getDayReport: (params) => api.get('/api/reports/day', { params }),
};
