import api from '@/lib/axios';
import { getFincaActivaId } from '@/utils/fincaActiva';

const prefix = '/inventario';
const fincaConfig = (fincaId?: number | null) => {
  const id = fincaId ?? (Number(getFincaActivaId()) || undefined);
  return id ? { params: { fincaId: id }, headers: { 'x-finca-id': String(id) } } : {};
};
export const inventarioService = {
  getInventarios: async (fincaId?: number | null) => (await api.get(prefix, fincaConfig(fincaId))).data,
  getMovimientos: async () => (await api.get(`${prefix}/movimientos`, fincaConfig())).data,
  createMovimiento: async (data: Record<string, unknown>) => (await api.post(`${prefix}/movimientos`, data, fincaConfig())).data,
  consumirEnCultivo: async (data: { cultivoId: number; cosechaId?: number; productoInventarioId: number; cantidad: number; unidad: string; fecha: string; observaciones?: string }, fincaId?: number | null) => (await api.post(`${prefix}/consumos/cultivo`, data, fincaConfig(fincaId))).data,
};
