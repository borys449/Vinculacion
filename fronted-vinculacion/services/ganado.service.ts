import api from '@/lib/axios';
import { getFincaActivaId } from '@/utils/fincaActiva';

export interface Ganado {
  id: number;
  identificacion: string;
  cantidad: number;
  tipo: 'bovino' | 'porcino' | 'ovino' | 'caprino' | 'avicola' | 'oviparo' | 'otro';
  especie?: 'gallina' | 'pato' | 'pavo' | 'codorniz' | 'ganso' | null;
  raza?: string | null;
  proposito?: 'leche' | 'huevos' | 'carne' | 'lana' | 'doble_proposito' | 'reproduccion' | null;
  fechaNacimiento: string;
  sexo: 'macho' | 'hembra' | null;
  pesoInicial?: number | null;
  pesoActual?: number | null;
  estadoSalud: 'sano' | 'en_recuperacion' | 'enfermo';
  estado: 'activo' | 'inactivo' | 'vendido' | 'enfermo' | 'gestacion' | 'fallecido';
  observaciones?: string | null;
  foto?: string | null;
  responsableId: number;
  responsable?: {
    id: number;
    nombre: string;
    email?: string;
  } | null;
  loteId?: number | null;
  fincaId?: number | null;
  lote?: {
    id: number;
    nombre: string;
    tipo: 'agricultura' | 'ganaderia';
  } | null;
  activo: boolean;
  fechaRegistro: string;
  evaluacionBiologica?: {
    edadMeses: number | null;
    advertencias: string[];
  };
}

export type GanadoFormData = Omit<
  Ganado,
  'id' | 'responsableId' | 'responsable' | 'fechaRegistro' | 'evaluacionBiologica'
>;

export type CrearGanadoFormData = GanadoFormData;

interface ApiResponse<T> {
  success: boolean;
  data: T;
  count?: number;
  message?: string;
  advertenciasBiologicas?: string[];
}

export interface ProductoInventarioSaldo {
  id: number;
  nombre: string;
  categoria: string;
  unidad: string;
  existencia: number;
  valorEstimado: number;
  costoUnitario: number;
}

export interface ConsumoLote {
  id: number;
  fincaId: number;
  loteId: number | null;
  loteNombreSnapshot: string;
  ganadoId?: number | null;
  productoInventarioId: number;
  productoNombreSnapshot: string;
  categoriaSnapshot?: string | null;
  unidadSnapshot: string;
  movimientoInventarioId: number;
  operacionId?: string | null;
  fecha: string;
  cantidad: number | string;
  costoUnitario: number | string;
  costoTotal: number | string;
  observaciones?: string | null;
  registradoPorId: number;
  fechaRegistro: string;
  lote?: {
    id: number;
    nombre: string;
    tipo: string;
  } | null;
  ganado?: {
    id: number;
    identificacion: string;
    tipo: string;
    cantidad: number;
  } | null;
  productoInventario?: {
    id: number;
    nombre: string;
    categoria: string;
    unidad: string;
  } | null;
  registradoPor?: {
    id: number;
    nombre: string;
  } | null;
}

export interface ProductoConsumidoResumen {
  productoInventarioId: number;
  nombre: string;
  categoria: string;
  unidad: string;
  cantidadTotal: number;
  costoTotal: number;
  costoUnitarioPromedio: number;
  cantidadRegistros: number;
}

export interface ResumenConsumoPorLote {
  loteId: number;
  loteNombre: string;
  gastoAcumulado: number;
  cantidadRegistros: number;
  ultimaFecha: string;
  productosResumen: ProductoConsumidoResumen[];
}

export interface ConsumoLoteListadoResponse {
  consumos: ConsumoLote[];
  productosInventario: ProductoInventarioSaldo[];
  resumen: {
    gastoAcumulado: number;
    totalRegistros: number;
    productosUtilizados: number;
    productosResumen: ProductoConsumidoResumen[];
    porLote: ResumenConsumoPorLote[];
  };
}

export interface RegistrarConsumoLotePayload {
  loteId: number;
  ganadoId?: number | null;
  productoInventarioId: number;
  fecha: string;
  cantidad: number;
  observaciones?: string;
  operacionId?: string;
  fincaId?: number | string | null;
}

export const ganadoService = {
  getAll: async (params?: {
    search?: string;
    estado?: string;
    tipo?: string;
    proposito?: string;
    fincaId?: number | string | null;
  }) => {
    const activeFincaId = params?.fincaId ?? getFincaActivaId();
    const queryParams = {
      ...(params || {}),
      ...(activeFincaId ? { fincaId: Number(activeFincaId) } : {}),
    };
    const response = await api.get<ApiResponse<Ganado[]>>('/ganado', {
      params: queryParams,
    });
    return response.data;
  },

  getById: async (id: number, fincaId?: number | string | null) => {
    const activeFincaId = fincaId ?? getFincaActivaId();
    const response = await api.get<ApiResponse<Ganado>>(`/ganado/${id}`, {
      params: activeFincaId ? { fincaId: Number(activeFincaId) } : undefined,
    });
    return response.data;
  },

  create: async (
    data: CrearGanadoFormData,
    foto?: File | null,
    fincaId?: number | string | null
  ) => {
    const activeFincaId = fincaId ?? data.fincaId ?? getFincaActivaId();
    const payload = {
      ...data,
      ...(activeFincaId ? { fincaId: Number(activeFincaId) } : {}),
    };
    const body = foto ? createAnimalFormData(payload, foto) : payload;
    const response = await api.post<
      ApiResponse<Ganado> & {
        cantidadRegistrada?: number;
      }
    >('/ganado', body, foto ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined);
    return response.data;
  },

  update: async (
    id: number,
    data: Partial<GanadoFormData>,
    foto?: File | null,
    fincaId?: number | string | null
  ) => {
    const activeFincaId = fincaId ?? data.fincaId ?? getFincaActivaId();
    const payload = {
      ...data,
      ...(activeFincaId ? { fincaId: Number(activeFincaId) } : {}),
    };
    const body = foto ? createAnimalFormData(payload, foto) : payload;
    const response = await api.put<ApiResponse<Ganado>>(
      `/ganado/${id}`,
      body,
      foto ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined
    );
    return response.data;
  },

  getPhoto: async (id: number): Promise<Blob> => {
    const response = await api.get(`/ganado/${id}/foto`, { responseType: 'blob' });
    return response.data;
  },

  delete: async (id: number, fincaId?: number | string | null) => {
    const activeFincaId = fincaId ?? getFincaActivaId();
    const response = await api.delete(`/ganado/${id}`, {
      params: activeFincaId ? { fincaId: Number(activeFincaId) } : undefined,
    });
    return response.data;
  },

  getConsumosLote: async (params?: {
    loteId?: number;
    ganadoId?: number;
    productoInventarioId?: number;
    fincaId?: number | string | null;
  }) => {
    const activeFincaId = params?.fincaId ?? getFincaActivaId();
    const queryParams = {
      ...(params?.loteId ? { loteId: params.loteId } : {}),
      ...(params?.ganadoId ? { ganadoId: params.ganadoId } : {}),
      ...(params?.productoInventarioId
        ? { productoInventarioId: params.productoInventarioId }
        : {}),
      ...(activeFincaId ? { fincaId: Number(activeFincaId) } : {}),
    };
    const response = await api.get<ApiResponse<ConsumoLoteListadoResponse>>(
      '/ganado/consumos-lote',
      {
        params: queryParams,
        headers: activeFincaId ? { 'x-finca-id': String(Number(activeFincaId)) } : undefined,
      }
    );
    return response.data;
  },

  registrarConsumoLote: async (data: RegistrarConsumoLotePayload) => {
    const activeFincaId = data.fincaId ?? getFincaActivaId();
    const payload = {
      ...data,
      ...(activeFincaId ? { fincaId: Number(activeFincaId) } : {}),
    };
    const response = await api.post<
      ApiResponse<ConsumoLote> & { productoActualizado?: ProductoInventarioSaldo | null }
    >('/ganado/consumos-lote', payload, {
      headers: activeFincaId ? { 'x-finca-id': String(Number(activeFincaId)) } : undefined,
    });
    return response.data;
  },
};

function createAnimalFormData(data: object, foto: File) {
  const formData = new FormData();
  formData.append('data', JSON.stringify(data));
  formData.append('foto', foto);
  return formData;
}
