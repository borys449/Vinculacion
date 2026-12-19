export type TipoCosecha = 'unica' | 'multiple';

export interface OpcionCultivo {
  nombre: string;
  tipoCosecha: TipoCosecha;
}

export interface CategoriaCultivo {
  id: string;
  nombre: string;
  cultivos: OpcionCultivo[];
}

export const catalogoCultivos: CategoriaCultivo[] = [
  {
    id: 'vegetal',
    nombre: 'Vegetales',
    cultivos: [
      { nombre: 'Albahaca', tipoCosecha: 'multiple' },
      { nombre: 'Apio', tipoCosecha: 'unica' },
      { nombre: 'Cebolla', tipoCosecha: 'unica' },
      { nombre: 'Cilantro', tipoCosecha: 'unica' },
      { nombre: 'Espinaca', tipoCosecha: 'multiple' },
      { nombre: 'Lechuga', tipoCosecha: 'unica' },
      { nombre: 'Perejil', tipoCosecha: 'multiple' },
      { nombre: 'Zanahoria', tipoCosecha: 'unica' },
    ],
  },
  {
    id: 'hortaliza',
    nombre: 'Hortalizas',
    cultivos: [
      { nombre: 'Ajo', tipoCosecha: 'unica' },
      { nombre: 'Brócoli', tipoCosecha: 'unica' },
      { nombre: 'Col', tipoCosecha: 'unica' },
      { nombre: 'Coliflor', tipoCosecha: 'unica' },
      { nombre: 'Pepino', tipoCosecha: 'multiple' },
      { nombre: 'Pimiento', tipoCosecha: 'multiple' },
      { nombre: 'Tomate', tipoCosecha: 'multiple' },
      { nombre: 'Yuca', tipoCosecha: 'unica' },
      { nombre: 'Zapallo', tipoCosecha: 'multiple' },
      { nombre: 'Zucchini', tipoCosecha: 'multiple' },
    ],
  },
  {
    id: 'frutal',
    nombre: 'Frutales',
    cultivos: [
      { nombre: 'Aguacate', tipoCosecha: 'multiple' },
      { nombre: 'Banano', tipoCosecha: 'multiple' },
      { nombre: 'Cacao', tipoCosecha: 'multiple' },
      { nombre: 'Café', tipoCosecha: 'multiple' },
      { nombre: 'Coco', tipoCosecha: 'multiple' },
      { nombre: 'Limón', tipoCosecha: 'multiple' },
      { nombre: 'Maracuyá', tipoCosecha: 'multiple' },
      { nombre: 'Naranja', tipoCosecha: 'multiple' },
      { nombre: 'Papaya', tipoCosecha: 'multiple' },
      { nombre: 'Piña', tipoCosecha: 'unica' },
      { nombre: 'Plátano', tipoCosecha: 'multiple' },
    ],
  },
  {
    id: 'cereal',
    nombre: 'Cereales y granos',
    cultivos: [
      { nombre: 'Arroz', tipoCosecha: 'unica' },
      { nombre: 'Fréjol', tipoCosecha: 'unica' },
      { nombre: 'Maíz', tipoCosecha: 'unica' },
      { nombre: 'Maní', tipoCosecha: 'unica' },
      { nombre: 'Quinua', tipoCosecha: 'unica' },
      { nombre: 'Soya', tipoCosecha: 'unica' },
      { nombre: 'Trigo', tipoCosecha: 'unica' },
    ],
  },
  {
    id: 'leguminosa',
    nombre: 'Leguminosas',
    cultivos: [
      { nombre: 'Arveja', tipoCosecha: 'unica' },
      { nombre: 'Lenteja', tipoCosecha: 'unica' },
      { nombre: 'Vainita', tipoCosecha: 'multiple' },
    ],
  },
  { id: 'otro', nombre: 'Otro', cultivos: [] },
];

export const normalizarNombreCultivo = (nombre: string) =>
  nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('es');

