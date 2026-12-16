import api from '@/lib/axios';

export interface Cultivo {
  id: number;
  nombre: string;
  tipo: 'vegetal' | 'frutal' | 'cereal' | 'hortaliza' | 'leguminosa' | 'otro';
  tipoCosecha: 'unica' | 'multiple';
  nombreNormalizado?: string;
  portadaImagenId?: number | null;
  area: number;
  unidad: 'metros' | 'hectareas';
  ubicacion?: string;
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

export const cultivoService = {
  // 👈 Modificado para aceptar la query de búsqueda opcional
  getAll: async (search?: string) => {
    const response = await api.get('/cultivos', {
      params: search ? { search } : {},
    });
    return response.data;
  },

  getById: async (id: number) => {
    const response = await api.get(`/cultivos/${id}`);
    return response.data;
  },

  create: async (data: CultivoFormData) => {
    const response = await api.post('/cultivos', data);
    return response.data;
  },

  update: async (id: number, data: Partial<CultivoFormData>) => {
    const response = await api.put(`/cultivos/${id}`, data);
    return response.data;
  },

  delete: async (id: number) => {
    const response = await api.delete(`/cultivos/${id}`);
    return response.data;
  },

  getImages: async (cultivoId: number): Promise<{ success: boolean; data: CultivoImagen[] }> => {
    const response = await api.get(`/cultivos/${cultivoId}/imagenes`);
    return response.data;
  },

  setCoverImage: async (cultivoId: number, imagenId: number) => {
    const response = await api.put(`/cultivos/${cultivoId}/portada`, { imagenId });
    return response.data;
  },

  getImageUrl: async (imagenId: number): Promise<string> => {
    const response = await api.get(`/cultivos/imagenes/${imagenId}/archivo`, { responseType: 'blob' });
    return URL.createObjectURL(response.data);
  },

  addImage: async (cultivoId: number, file: File, titulo: string, descripcion: string, etapa: CultivoImagen['etapa']) => {
    const formData = new FormData();
    formData.append('imagen', file);
    formData.append('titulo', titulo);
    formData.append('descripcion', descripcion);
    formData.append('etapa', etapa);
    const response = await api.post(`/cultivos/${cultivoId}/imagenes`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  getHarvestHistory: async (nombre: string): Promise<{ success: boolean; data: HistorialCosechas }> => {
    const response = await api.get('/cultivos/historial-cosechas', { params: { nombre } });
    return response.data;
  },

  getHarvests: async (cultivoId: number): Promise<{ success: boolean; data: Cosecha[] }> => {
    const response = await api.get(`/cultivos/${cultivoId}/cosechas`);
    return response.data;
  },

  startHarvest: async (cultivoId: number, fechaInicio: string) => {
    const response = await api.post(`/cultivos/${cultivoId}/cosechas`, { fechaInicio });
    return response.data;
  },

  requestHarvestClosure: async (cosechaId: number, data: {
    fechaCulminacion: string;
    rendimiento: number;
    unidadRendimiento: string;
    observaciones?: string;
  }) => {
    const response = await api.put(`/cultivos/cosechas/${cosechaId}/solicitar-cierre`, data);
    return response.data;
  },

  confirmHarvestClosure: async (cosechaId: number, ingresos: number) => {
    const response = await api.put(`/cultivos/cosechas/${cosechaId}/confirmar-cierre`, { ingresos });
    return response.data;
  },

  closeHarvest: async (cosechaId: number, data: {
    fechaCulminacion: string;
    rendimiento: number;
    unidadRendimiento: string;
    ingresos: number;
    costos: number;
    observaciones?: string;
    productos?: ProductoCosecha[];
  }) => {
    const response = await api.put(`/cultivos/cosechas/${cosechaId}/cerrar`, data);
    return response.data;
  },

  updateHarvest: async (cosechaId: number, data: {
    rendimiento?: number;
    unidadRendimiento?: string;
    ingresos?: number;
    costos?: number;
    observaciones?: string;
    productos?: ProductoCosecha[];
  }) => {
    const response = await api.put(`/cultivos/cosechas/${cosechaId}`, data);
    return response.data;
  },
};
