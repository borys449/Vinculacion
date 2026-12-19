import api from '@/lib/axios';

export interface Registro {
  id: number;
  tipo:
    | 'cultivo'
    | 'ganado'
    | 'mantenimiento'
    | 'produccion'
    | 'venta'
    | 'leche'
    | 'lote'
    | 'otro';
  categoria: string;
  descripcion: string;
  fecha: string;
  cantidad?: number;
  unidad?:
    | 'kg'
    | 'toneladas'
    | 'litros'
    | 'unidades'
    | 'metros'
    | 'hectareas'
    | 'otro';
  costo?: number;
  ingresos?: number;
  observaciones?: string;
  cultivoId?: number;
  cosechaId?: number;
  ganadoId?: number;
  loteId?: number;
  fincaId?: number;
  registradoPorId: number;
  registradoPor?: any;
  cultivo?: any;
  cosecha?: any;
  ganado?: any;
  lote?: {
    id: number;
    nombre: string;
    tipo: 'agricultura' | 'ganaderia';
  };
  finca?: {
    id: number;
    nombre: string;
  };
  fechaRegistro: string;
}

export type RegistroFormData = Omit<
  Registro,
  | 'id'
  | 'registradoPorId'
  | 'registradoPor'
  | 'cultivo'
  | 'ganado'
  | 'fechaRegistro'
>;

const construirConfigFinca = (fincaId?: number | null, paramsExtra: Record<string, any> = {}) => {
  const params: Record<string, any> = { ...paramsExtra };
  const headers: Record<string, string> = {};

  if (fincaId !== undefined && fincaId !== null && Number(fincaId) > 0) {
    params.fincaId = Number(fincaId);
    headers['x-finca-id'] = String(Number(fincaId));
  }

  return { params, headers };
};

export const registroService = {
  getAll: async (area?: string, fincaId?: number | null, operativos?: boolean) => {
    const paramsExtra: Record<string, any> = {};
    if (area) paramsExtra.area = area;
    if (operativos === false) paramsExtra.operativos = 'false';

    const { params, headers } = construirConfigFinca(fincaId, paramsExtra);
    const response = await api.get('/registros', { params, headers });
    return response.data;
  },

  getBitacora: async (area?: string, fincaId?: number | null) => {
    const paramsExtra: Record<string, any> = { operativos: 'false' };
    if (area) paramsExtra.area = area;

    const { params, headers } = construirConfigFinca(fincaId, paramsExtra);
    const response = await api.get('/registros', { params, headers });
    return response.data;
  },

  getResumenFinanciero: async (area?: string, fincaId?: number | null) => {
    const paramsExtra: Record<string, any> = {};
    if (area) paramsExtra.area = area;

    const { params, headers } = construirConfigFinca(fincaId, paramsExtra);
    const response = await api.get('/registros/resumen-financiero', { params, headers });
    return response.data;
  },

  getDashboardStats: async (area?: string, fincaId?: number | null) => {
    const paramsExtra: Record<string, any> = {};
    if (area) paramsExtra.area = area;

    const { params, headers } = construirConfigFinca(fincaId, paramsExtra);
    const response = await api.get('/registros/dashboard-stats', { params, headers });
    return response.data;
  },

  getById: async (id: number, fincaId?: number | null) => {
    const { params, headers } = construirConfigFinca(fincaId);
    const response = await api.get(`/registros/${id}`, { params, headers });
    return response.data;
  },

  create: async (data: RegistroFormData, fincaId?: number | null) => {
    const fincaResuelta =
      fincaId !== undefined && fincaId !== null && Number(fincaId) > 0
        ? Number(fincaId)
        : (data as any)?.fincaId;

    const payload: any = {
      ...data,
      ...(fincaResuelta ? { fincaId: Number(fincaResuelta) } : {}),
    };

    const { params, headers } = construirConfigFinca(fincaResuelta);
    const response = await api.post('/registros', payload, { params, headers });
    return response.data;
  },

  update: async (id: number, data: Partial<RegistroFormData>, fincaId?: number | null) => {
    const fincaResuelta =
      fincaId !== undefined && fincaId !== null && Number(fincaId) > 0
        ? Number(fincaId)
        : (data as any)?.fincaId;

    const payload: any = {
      ...data,
      ...(fincaResuelta ? { fincaId: Number(fincaResuelta) } : {}),
    };

    const { params, headers } = construirConfigFinca(fincaResuelta);
    const response = await api.put(`/registros/${id}`, payload, { params, headers });
    return response.data;
  },

  delete: async (id: number, fincaId?: number | null) => {
    const { params, headers } = construirConfigFinca(fincaId);
    const response = await api.delete(`/registros/${id}`, { params, headers });
    return response.data;
  },
};