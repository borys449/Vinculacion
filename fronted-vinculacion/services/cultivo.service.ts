import api from '@/lib/axios';
import { getFincaActivaId } from '@/utils/fincaActiva';

export interface Cultivo {
  id: number;
  nombre: string;
  tipo: 'vegetal' | 'frutal' | 'cereal' | 'hortaliza' | 'leguminosa' | 'otro';
  tipoCosecha: 'unica' | 'multiple';
  nombreNormalizado?: string;
  portadaImagenId?: number | null;
  area: number;
  unidad: 'metros' | 'hectareas' | 'kilometros';
  ubicacion?: string;
  fincaId?: number;
  fechaSiembra: string;
  fechaCosechaEstimada?: string | null;
  cantidadPlantas?: number | null;
  estado: 'siembra' | 'crecimiento' | 'floracion' | 'cosecha' | 'completado';
  rendimiento?: number | null;
  unidadRendimiento?: string | null;
  observaciones?: string | null;
  responsableId: number;
  responsable?: any;
  fechaRegistro: string;
  loteId?: number;
  variedad?: string | null;
  tipoPlanta?: string;
  lote?: { id: number; nombre: string; tipo: 'agricultura' | 'ganaderia' };
  cosechas?: Cosecha[];
  registros?: any[];
  areaHectareas?: number;
}

export interface Cosecha {
  id: number;
  estado: 'en_curso' | 'pendiente_cierre' | 'culminada';
  fechaInicio: string;
  fechaCulminacion?: string | null;
  rendimiento?: number | null;
  unidadRendimiento?: string | null;
  ingresos?: number | null;
  costos?: number | null;
  gananciaNeta?: number | null;
  costosAcumulados?: number | null;
  ingresosAcumulados?: number | null;
  gananciaNetaAcumulada?: number | null;
  fechaCierreEconomico?: string | null;
  observaciones?: string | null;
  productos?: ProductoCosecha[];
  cultivoId: number;
  registros?: any[];
}

export interface ProductoCosecha {
  nombre: string;
  tipo: 'semilla' | 'fertilizante' | 'insecticida' | 'fungicida' | 'herbicida' | 'otro';
  cantidad: number;
  unidad: string;
  costo: number;
  fecha: string;
  observaciones?: string;
}

export interface HistorialCosechas {
  nombre: string;
  total: number;
  rentables: number;
  noRentables: number;
  mensaje: string;
  cosechas: (Cosecha & { rentable: boolean; cultivo: Cultivo })[];
}

export interface CultivoImagen {
  id: number;
  titulo: string;
  descripcion: string;
  etapa: 'siembra' | 'crecimiento' | 'cosecha';
  mimeType: string;
  tamano: number;
  cultivoId: number;
  fechaRegistro: string;
}

export type CultivoFormData = Omit<
  Cultivo,
  'id' | 'responsableId' | 'responsable' | 'fechaRegistro' | 'area' | 'unidad' | 'rendimiento'
>;

const construirConfigFinca = (fincaId?: number | string | null, paramsExtra: Record<string, any> = {}) => {
  const activeFincaId = fincaId ?? getFincaActivaId();
  const params: Record<string, any> = { ...paramsExtra };
  const headers: Record<string, string> = {};

  if (activeFincaId !== undefined && activeFincaId !== null && Number(activeFincaId) > 0) {
    params.fincaId = Number(activeFincaId);
    headers['x-finca-id'] = String(Number(activeFincaId));
  }

  return { params, headers };
};

export const cultivoService = {
  getAll: async (search?: string, fincaId?: number | string | null) => {
    const { params, headers } = construirConfigFinca(fincaId, search ? { search } : {});
    const response = await api.get('/cultivos', { params, headers });
    return response.data;
  },

  getById: async (id: number, fincaId?: number | string | null) => {
    const { params, headers } = construirConfigFinca(fincaId);
    const response = await api.get(`/cultivos/${id}`, { params, headers });
    return response.data;
  },

  create: async (data: CultivoFormData, fincaId?: number | string | null) => {
    const activeFincaId = fincaId ?? data.fincaId ?? getFincaActivaId();
    const { params, headers } = construirConfigFinca(activeFincaId);
    const response = await api.post(
      '/cultivos',
      {
        ...data,
        ...(activeFincaId ? { fincaId: Number(activeFincaId) } : {}),
      },
      { params, headers }
    );
    return response.data;
  },

  update: async (
    id: number,
    data: Partial<CultivoFormData>,
    fincaId?: number | string | null
  ) => {
    const activeFincaId = fincaId ?? data.fincaId ?? getFincaActivaId();
    const { params, headers } = construirConfigFinca(activeFincaId);
    const response = await api.put(
      `/cultivos/${id}`,
      {
        ...data,
        ...(activeFincaId ? { fincaId: Number(activeFincaId) } : {}),
      },
      { params, headers }
    );
    return response.data;
  },

  delete: async (id: number, fincaId?: number | string | null) => {
    const { params, headers } = construirConfigFinca(fincaId);
    const response = await api.delete(`/cultivos/${id}`, { params, headers });
    return response.data;
  },

  getImages: async (
    cultivoId: number,
    fincaId?: number | string | null
  ): Promise<{ success: boolean; data: CultivoImagen[] }> => {
    const { params, headers } = construirConfigFinca(fincaId);
    const response = await api.get(`/cultivos/${cultivoId}/imagenes`, { params, headers });
    return response.data;
  },

  setCoverImage: async (cultivoId: number, imagenId: number, fincaId?: number | string | null) => {
    const { params, headers } = construirConfigFinca(fincaId);
    const response = await api.put(`/cultivos/${cultivoId}/portada`, { imagenId }, { params, headers });
    return response.data;
  },

  getImageUrl: async (imagenId: number, fincaId?: number | string | null): Promise<string> => {
    const { params, headers } = construirConfigFinca(fincaId);
    const response = await api.get(`/cultivos/imagenes/${imagenId}/archivo`, {
      responseType: 'blob',
      params,
      headers,
    });
    return URL.createObjectURL(response.data);
  },

  addImage: async (
    cultivoId: number,
    file: File,
    titulo: string,
    descripcion: string,
    etapa: CultivoImagen['etapa'],
    fincaId?: number | string | null
  ) => {
    const formData = new FormData();
    formData.append('imagen', file);
    formData.append('titulo', titulo);
    formData.append('descripcion', descripcion);
    formData.append('etapa', etapa);
    const { params, headers } = construirConfigFinca(fincaId);
    const response = await api.post(`/cultivos/${cultivoId}/imagenes`, formData, {
      params,
      headers: {
        ...headers,
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },

  getHarvestHistory: async (
    nombre: string,
    fincaId?: number | string | null
  ): Promise<{ success: boolean; data: HistorialCosechas }> => {
    const { params, headers } = construirConfigFinca(fincaId, { nombre });
    const response = await api.get('/cultivos/historial-cosechas', { params, headers });
    return response.data;
  },

  getHarvests: async (
    cultivoId: number,
    fincaId?: number | string | null
  ): Promise<{ success: boolean; data: Cosecha[] }> => {
    const { params, headers } = construirConfigFinca(fincaId);
    const response = await api.get(`/cultivos/${cultivoId}/cosechas`, { params, headers });
    return response.data;
  },

  startHarvest: async (cultivoId: number, fechaInicio: string, fincaId?: number | string | null) => {
    const { params, headers } = construirConfigFinca(fincaId);
    const response = await api.post(`/cultivos/${cultivoId}/cosechas`, { fechaInicio }, { params, headers });
    return response.data;
  },

  requestHarvestClosure: async (
    cosechaId: number,
    data: {
      fechaCulminacion: string;
      rendimiento: number;
      unidadRendimiento: string;
      observaciones?: string;
    },
    fincaId?: number | string | null
  ) => {
    const { params, headers } = construirConfigFinca(fincaId);
    const response = await api.put(`/cultivos/cosechas/${cosechaId}/solicitar-cierre`, data, {
      params,
      headers,
    });
    return response.data;
  },

  confirmHarvestClosure: async (
    cosechaId: number,
    ingresos: number,
    fincaId?: number | string | null
  ) => {
    const { params, headers } = construirConfigFinca(fincaId);
    const response = await api.put(
      `/cultivos/cosechas/${cosechaId}/confirmar-cierre`,
      { ingresos },
      { params, headers }
    );
    return response.data;
  },

  closeHarvest: async (
    cosechaId: number,
    data: {
      fechaCulminacion: string;
      rendimiento: number;
      unidadRendimiento: string;
      ingresos: number;
      costos: number;
      observaciones?: string;
      productos?: ProductoCosecha[];
    },
    fincaId?: number | string | null
  ) => {
    const { params, headers } = construirConfigFinca(fincaId);
    const response = await api.put(`/cultivos/cosechas/${cosechaId}/cerrar`, data, {
      params,
      headers,
    });
    return response.data;
  },

  updateHarvest: async (
    cosechaId: number,
    data: {
      rendimiento?: number;
      unidadRendimiento?: string;
      ingresos?: number;
      costos?: number;
      observaciones?: string;
      productos?: ProductoCosecha[];
    },
    fincaId?: number | string | null
  ) => {
    const { params, headers } = construirConfigFinca(fincaId);
    const response = await api.put(`/cultivos/cosechas/${cosechaId}`, data, {
      params,
      headers,
    });
    return response.data;
  },
};
