import { z } from 'zod';

const fechaLocalActual = () => {
  const ahora = new Date();
  return new Date(ahora.getTime() - ahora.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

export const cultivoSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(3, 'El nombre del cultivo debe tener al menos 3 caracteres'),
  tipo: z.enum(['vegetal', 'frutal', 'cereal', 'hortaliza', 'leguminosa', 'otro'], {
    message: 'Tipo de cultivo no válido',
  }),
  tipoCosecha: z.enum(['unica', 'multiple'], {
    message: 'Selecciona si el cultivo tendrá una cosecha o varias',
  }),
  tipoPlanta: z.string().optional().default(''),
  loteId: z.coerce
    .number({ message: 'El lote es obligatorio' })
    .positive('Debe seleccionar obligatoriamente un lote agrícola válido'),
  fechaSiembra: z
    .string()
    .min(1, 'La fecha de siembra es requerida')
    .refine((val) => !isNaN(Date.parse(val)), 'Fecha de siembra no válida')
    .refine((val) => val <= fechaLocalActual(), 'La fecha de siembra no puede ser posterior a hoy'),
  fechaCosechaEstimada: z
    .string()
    .optional()
    .or(z.literal(''))
    .refine((val) => !val || !isNaN(Date.parse(val)), 'Fecha de cosecha no válida'),
  cantidadPlantas: z.coerce
    .number({ message: 'Ingresa la cantidad de plantas' })
    .int('La cantidad de plantas debe ser un número entero')
    .min(0, 'La cantidad no puede ser negativa')
    .max(1000000000, 'La cantidad de plantas es demasiado grande'),
  estado: z.enum(['siembra', 'crecimiento', 'floracion', 'cosecha', 'completado'], {
    message: 'Estado no válido',
  }),
  observaciones: z.string().trim().optional(),
});

export type CultivoSchemaType = z.infer<typeof cultivoSchema>;
