import api from '@/lib/axios';
import { getFincaActivaId } from '@/utils/fincaActiva';

const prefix = '/inventario';
const buildFincaConfig = (fincaId?: number | string | null) => {
  const activeFincaId = fincaId ?? getFincaActivaId();
  if (!activeFincaId) return undefined;
  const numId = Number(activeFincaId);
  if (!Number.isFinite(numId) || numId <= 0) return undefined;
  return {
    params: { fincaId: numId },
    headers: { 'x-finca-id': String(numId) },
  };
};

export const inventarioService = {
  getInventarios: async (fincaId?: number | string | null) =>
    (await api.get(prefix, buildFincaConfig(fincaId))).data,
  getMovimientos: async (fincaId?: number | string | null) =>
    (await api.get(`${prefix}/movimientos`, buildFincaConfig(fincaId))).data,
  createMovimiento: async (
    data: Record<string, unknown>,
    fincaId?: number | string | null
  ) => {
    const activeFincaId = fincaId ?? (data.fincaId as number | string | null | undefined) ?? getFincaActivaId();
    const payload = {
      ...data,
      ...(activeFincaId ? { fincaId: Number(activeFincaId) } : {}),
    };
    return (
      await api.post(
        `${prefix}/movimientos`,
        payload,
        buildFincaConfig(activeFincaId)
      )
    ).data;
  },
  consumirEnCultivo: async (
    data: {
      cultivoId: number;
      cosechaId?: number;
      productoInventarioId: number;
      cantidad: number;
      unidad: string;
      fecha: string;
      observaciones?: string;
    },
    fincaId?: number | string | null
  ) =>
    (
      await api.post(
        `${prefix}/consumos/cultivo`,
        data,
        buildFincaConfig(fincaId)
      )
    ).data,
};
