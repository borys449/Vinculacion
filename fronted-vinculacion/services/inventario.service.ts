import api from '@/lib/axios';

const prefix = '/inventario';
export const inventarioService = {
  getInventarios: async () => (await api.get(prefix)).data,
  getMovimientos: async () => (await api.get(`${prefix}/movimientos`)).data,
  createMovimiento: async (data: Record<string, unknown>) => (await api.post(`${prefix}/movimientos`, data)).data,
};
