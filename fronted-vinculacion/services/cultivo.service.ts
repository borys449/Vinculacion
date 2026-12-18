import api from '@/lib/axios';
import { getFincaActivaId } from '@/utils/fincaActiva';

export interface Cultivo {
  id: number;
  nombre: string;
  tipo: 'vegetal' | 'frutal' | 'cereal' | 'hortaliza' | 'leguminosa' | 'otro';
  area: number;
  unidad: 'metros' | 'hectareas' | 'kilometros';
  ubicacion: string;
  loteId?: number;
  fincaId?: number;
  fechaSiembra: string;
  fechaCosechaEstimada?: string | null;
  estado: 'siembra' | 'crecimiento' | 'floracion' | 'cosecha' | 'completado';
  rendimiento?: number | null;
  observaciones?: string | null;
  responsableId: number;
  responsable?: any;
  fechaRegistro: string;
}

export type CultivoFormData = Omit<
  Cultivo,
  'id' | 'responsableId' | 'responsable' | 'fechaRegistro'
>;

export const cultivoService = {
  getAll: async (search?: string, fincaId?: number | string | null) => {
    const activeFincaId = fincaId ?? getFincaActivaId();
    const response = await api.get('/cultivos', {
      params: {
        ...(search ? { search } : {}),
        ...(activeFincaId ? { fincaId: Number(activeFincaId) } : {}),
      },
    });
    return response.data;
  },

  getById: async (id: number, fincaId?: number | string | null) => {
    const activeFincaId = fincaId ?? getFincaActivaId();
    const response = await api.get(`/cultivos/${id}`, {
      params: activeFincaId ? { fincaId: Number(activeFincaId) } : undefined,
    });
    return response.data;
  },

  create: async (data: CultivoFormData, fincaId?: number | string | null) => {
    const activeFincaId = fincaId ?? data.fincaId ?? getFincaActivaId();
    const response = await api.post('/cultivos', {
      ...data,
      ...(activeFincaId ? { fincaId: Number(activeFincaId) } : {}),
    });
    return response.data;
  },

  update: async (
    id: number,
    data: Partial<CultivoFormData>,
    fincaId?: number | string | null
  ) => {
    const activeFincaId = fincaId ?? data.fincaId ?? getFincaActivaId();
    const response = await api.put(`/cultivos/${id}`, {
      ...data,
      ...(activeFincaId ? { fincaId: Number(activeFincaId) } : {}),
    });
    return response.data;
  },

  delete: async (id: number, fincaId?: number | string | null) => {
    const activeFincaId = fincaId ?? getFincaActivaId();
    const response = await api.delete(`/cultivos/${id}`, {
      params: activeFincaId ? { fincaId: Number(activeFincaId) } : undefined,
    });
    return response.data;
  },
};