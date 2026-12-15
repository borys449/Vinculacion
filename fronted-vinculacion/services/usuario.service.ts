import api from '@/lib/axios';
import { Usuario } from './auth.service';

const construirConfigFinca = (fincaId?: number | null) => {
  const params: Record<string, any> = {};
  const headers: Record<string, string> = {};

  if (fincaId !== undefined && fincaId !== null && Number(fincaId) > 0) {
    params.fincaId = Number(fincaId);
    headers['x-finca-id'] = String(Number(fincaId));
  }

  return { params, headers };
};

export const usuarioService = {
  getAll: async (fincaId?: number | null) => {
    const { params, headers } = construirConfigFinca(fincaId);
    const response = await api.get('/usuarios', { params, headers });
    return response.data;
  },

  getById: async (id: number, fincaId?: number | null) => {
    const { params, headers } = construirConfigFinca(fincaId);
    const response = await api.get(`/usuarios/${id}`, { params, headers });
    return response.data;
  },

  createOperador: async (data: any, fincaId?: number | null) => {
    const fincaResuelta =
      fincaId !== undefined && fincaId !== null && Number(fincaId) > 0
        ? Number(fincaId)
        : data?.fincaId;

    const payload = {
      ...data,
      ...(fincaResuelta ? { fincaId: Number(fincaResuelta) } : {}),
    };

    const { params, headers } = construirConfigFinca(fincaResuelta);
    const response = await api.post('/usuarios', payload, { params, headers });
    return response.data;
  },

  update: async (id: number, data: Partial<Usuario>, fincaId?: number | null) => {
    const fincaResuelta =
      fincaId !== undefined && fincaId !== null && Number(fincaId) > 0
        ? Number(fincaId)
        : (data as any)?.fincaId;

    const payload = {
      ...data,
      ...(fincaResuelta ? { fincaId: Number(fincaResuelta) } : {}),
    };

    const { params, headers } = construirConfigFinca(fincaResuelta);
    const response = await api.put(`/usuarios/${id}`, payload, { params, headers });
    return response.data;
  },

  delete: async (id: number, fincaId?: number | null) => {
    const { params, headers } = construirConfigFinca(fincaId);
    const response = await api.delete(`/usuarios/${id}`, { params, headers });
    return response.data;
  },

  changePassword: async (id: number, newPassword: string, fincaId?: number | null) => {
    const { params, headers } = construirConfigFinca(fincaId);
    const response = await api.put(
      `/usuarios/${id}/password`,
      { newPassword, ...(fincaId ? { fincaId: Number(fincaId) } : {}) },
      { params, headers }
    );
    return response.data;
  },
};