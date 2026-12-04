import api from '@/lib/axios';

export interface Cultivo {
  id: number;
  nombre: string;
  tipo: 'vegetal' | 'frutal' | 'cereal' | 'hortaliza' | 'leguminosa' | 'otro';
  area: number;
  unidad: 'metros' | 'hectareas';
  ubicacion: string;
  fechaSiembra: string;
  fechaCosechaEstimada?: string | null;
  estado: 'siembra' | 'crecimiento' | 'floracion' | 'cosecha' | 'completado';
  rendimiento?: number | null;
  observaciones?: string | null;
  responsableId: number;
  responsable?: any;
  fechaRegistro: string;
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
  'id' | 'responsableId' | 'responsable' | 'fechaRegistro'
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
};
