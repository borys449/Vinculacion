import api from '@/lib/axios';

export type ModoEquipoFinca = 'solo' | 'con_trabajadores';
export type ModoGestionFinca = 'basico' | 'avanzado';
export type UnidadAreaFinca = 'metros' | 'hectareas' | 'kilometros';
export type UnidadArea = UnidadAreaFinca;

export interface Lote {
  id: number;
  nombre: string;
  tipo: 'agricultura' | 'ganaderia';
  geometria: any;
  area?: number | null;
  unidad?: UnidadAreaFinca;
  fincaId: number;
  creadoPorId: number;
  creadoPor?: {
    id: number;
    nombre: string;
    tipo: string;
    area?: number | null;
  };
  cultivos?: Array<{
    id: number;
    nombre: string;
    tipo: string;
    area: number;
    unidad: string;
    estado: string;
  }>;
  ganado?: Array<{
    id: number;
    identificacion: string;
    tipo: string;
    raza?: string;
    especie?: string;
    proposito?: string;
  }>;
}

export interface Finca {
  id: number;
  nombre: string;
  ubicacion?: string | null;
  descripcion?: string | null;
  modoEquipo?: ModoEquipoFinca;
  modoGestion?: ModoGestionFinca;
  areaTotal?: number | null;
  unidadArea?: UnidadAreaFinca;
  poligonoPerimetro: any;
  propietarioId: number;
  tienePerimetro?: boolean;
  totalMiembros?: number;
  rolEnFinca?: 'administrador' | 'trabajador';
  esPropietario?: boolean;
  favorita?: boolean;
  lotes?: Lote[];
}

export interface LoteInicialPayload {
  nombre: string;
  tipo: 'agricultura' | 'ganaderia';
  area: number;
  unidad?: UnidadAreaFinca;
}

export interface CrearFincaPayload {
  nombre: string;
  ubicacion?: string;
  descripcion?: string;
  modoEquipo?: ModoEquipoFinca;
  trabajadoresIds?: number[];
  poligonoPerimetro?: any;
  establecerActiva?: boolean;
  modoGestion?: ModoGestionFinca;
  areaTotal?: number;
  unidadArea?: UnidadAreaFinca;
  loteInicial?: LoteInicialPayload;
  lotesIniciales?: LoteInicialPayload[];
}

export const fincaService = {
  // Tablero estilo Lucidchart
  listarFincas: async () => {
    const response = await api.get('/fincas');
    return response.data;
  },

  crearFinca: async (data: CrearFincaPayload) => {
    const response = await api.post('/fincas', data);
    return response.data;
  },

  actualizarDetalles: async (
    id: number,
    data: {
      nombre?: string;
      ubicacion?: string | null;
      descripcion?: string | null;
      modoEquipo?: ModoEquipoFinca;
      modoGestion?: ModoGestionFinca;
      areaTotal?: number;
      unidadArea?: UnidadAreaFinca;
    }
  ) => {
    const response = await api.patch(`/fincas/${id}`, data);
    return response.data;
  },

  duplicarFinca: async (
    id: number,
    data?: { nombre?: string; copiarLotes?: boolean; copiarEquipo?: boolean }
  ) => {
    const response = await api.post(`/fincas/${id}/duplicar`, data || {});
    return response.data;
  },

  eliminarFinca: async (id: number) => {
    const response = await api.delete(`/fincas/${id}`);
    return response.data;
  },

  toggleFavorita: async (id: number, favorita?: boolean) => {
    const response = await api.patch(
      `/fincas/${id}/favorita`,
      typeof favorita === 'boolean' ? { favorita } : {}
    );
    return response.data;
  },

  // Vista interna de finca (soporta fincaId opcional)
  getMiFinca: async (fincaId?: number | string) => {
    const response = await api.get('/fincas/mi-finca', {
      params: fincaId ? { fincaId } : undefined,
    });
    return response.data;
  },

  actualizarPerimetro: async (
    poligonoPerimetro: any,
    nombre?: string,
    fincaId?: number | string
  ) => {
    const response = await api.put('/fincas/mi-finca/perimetro', {
      poligonoPerimetro,
      nombre,
      ...(fincaId ? { fincaId: Number(fincaId) } : {}),
    });
    return response.data;
  },

  eliminarMapaCompleto: async (fincaId?: number | string) => {
    const response = await api.delete('/fincas/mi-finca/mapa', {
      params: fincaId ? { fincaId: Number(fincaId) } : undefined,
    });
    return response.data;
  },

  // Equipo / trabajadores (solo al entrar a la finca)
  getUsuariosFinca: async (fincaId: number | string) => {
    const response = await api.get(`/fincas/${fincaId}/usuarios`);
    return response.data;
  },

  asignarUsuarioFinca: async (
    fincaId: number | string,
    usuarioId: number,
    rolEnFinca: 'administrador' | 'trabajador' = 'trabajador'
  ) => {
    const response = await api.post(`/fincas/${fincaId}/usuarios`, {
      usuarioId,
      rolEnFinca,
    });
    return response.data;
  },

  actualizarAsignacionFinca: async (
    fincaId: number | string,
    usuarioId: number,
    data: { activo?: boolean; rolEnFinca?: 'administrador' | 'trabajador' }
  ) => {
    const response = await api.patch(`/fincas/${fincaId}/usuarios/${usuarioId}`, data);
    return response.data;
  },

  // Lotes (asociados a fincaId si se indica)
  getLotes: async (fincaId?: number | string) => {
    const response = await api.get('/lotes', {
      params: fincaId ? { fincaId } : undefined,
    });
    return response.data;
  },

  crearLote: async (
    data: {
      nombre: string;
      tipo: 'agricultura' | 'ganaderia';
      geometria: any;
      area?: number;
      unidad?: UnidadAreaFinca;
      fincaId?: number | string;
    },
    fincaId?: number | string
  ) => {
    const targetFincaId = fincaId ?? data.fincaId;
    const response = await api.post('/lotes', {
      ...data,
      ...(targetFincaId ? { fincaId: Number(targetFincaId) } : {}),
    });
    return response.data;
  },

  actualizarLote: async (id: number, data: Partial<Lote>) => {
    const response = await api.put(`/lotes/${id}`, data);
    return response.data;
  },

  eliminarLote: async (id: number) => {
    const response = await api.delete(`/lotes/${id}`);
    return response.data;
  },
};