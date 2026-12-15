'use client';

import React, { useState } from 'react';

interface GuiaVisualMapaModalProps {
  open: boolean;
  onClose: () => void;
}

type TabGuia = 'finca' | 'lote' | 'modificar' | 'utilidades';

interface PasoGuia {
  numero?: string;
  titulo: string;
  descripcion: string;
  icono: React.ReactNode;
  badgeColor?: string;
}

const TABS: { id: TabGuia; label: string }[] = [
  { id: 'finca', label: '🏞️ Crear finca' },
  { id: 'lote', label: '🌱 Crear lote' },
  { id: 'modificar', label: '✏️ Modificar' },
  { id: 'utilidades', label: '🛠️ Utilidades' },
];

const IconoPoligono = () => (
  <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-white border border-gray-300 shadow-sm text-gray-800 shrink-0">
    <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current">
      <path d="M4 7l8-4 8 5-3 11H6L4 7zm2.2 1.2l1.4 8.8h8.1l2.2-8.2-6-3.7-5.7 3.1z" />
    </svg>
  </span>
);

const IconoBoton = ({
  texto,
  clase,
}: {
  texto: string;
  clase: string;
}) => (
  <span
    className={`inline-flex items-center justify-center px-2.5 py-1.5 rounded-lg text-[11px] font-bold shadow-sm shrink-0 ${clase}`}
  >
    {texto}
  </span>
);

const PASOS_POR_TAB: Record<TabGuia, PasoGuia[]> = {
  finca: [
    {
      numero: '1',
      titulo: 'Presionar el botón de crear finca',
      descripcion: 'Selecciona "Perímetro Finca" en la barra superior para activar el trazado general.',
      icono: <IconoBoton texto="Perímetro Finca" clase="bg-blue-600 text-white" />,
      badgeColor: 'bg-blue-600',
    },
    {
      numero: '2',
      titulo: 'Presionar el ícono del polígono',
      descripcion: 'Haz clic en el ícono de polígono ubicado en la esquina superior derecha del mapa.',
      icono: <IconoPoligono />,
      badgeColor: 'bg-blue-600',
    },
    {
      numero: '3',
      titulo: 'Ubicar los polígonos de la finca en el mapa',
      descripcion: 'Haz clic punto por punto sobre el visor satelital para marcar todo el borde de la finca.',
      icono: (
        <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 text-lg shrink-0">
          🗺️
        </span>
      ),
      badgeColor: 'bg-blue-600',
    },
    {
      numero: '4',
      titulo: 'Presionar el botón Finalizar y guardar',
      descripcion: 'Al cerrar el perímetro, presiona "Finalizar" arriba a la derecha y luego "Guardar Cambios".',
      icono: <IconoBoton texto="Finalizar" clase="bg-gray-800 text-white" />,
      badgeColor: 'bg-emerald-600',
    },
  ],
  lote: [
    {
      numero: '1',
      titulo: 'Escribir el nombre del lote',
      descripcion: 'Entra a "Crear Lote", escribe el nombre del lote y elige su rama (Agricultura o Ganadería).',
      icono: (
        <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-green-50 border border-green-300 text-green-900 text-[11px] font-semibold shrink-0">
          🏷️ Nombre del lote
        </span>
      ),
      badgeColor: 'bg-green-600',
    },
    {
      numero: '2',
      titulo: 'Presionar el ícono del polígono',
      descripcion: 'Haz clic en el ícono de polígono en la esquina superior derecha del mapa.',
      icono: <IconoPoligono />,
      badgeColor: 'bg-green-600',
    },
    {
      numero: '3',
      titulo: 'Establecer los límites del lote en el mapa',
      descripcion: 'Marca los puntos del lote dentro de la finca; el borde se ajustará automáticamente sin solaparse.',
      icono: (
        <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-green-50 border border-green-200 text-lg shrink-0">
          🌱
        </span>
      ),
      badgeColor: 'bg-green-600',
    },
    {
      numero: '4',
      titulo: 'Presionar Finalizar y guardar',
      descripcion: 'Haz clic en "Finalizar" al terminar el polígono y luego en "Guardar Cambios".',
      icono: <IconoBoton texto="Finalizar" clase="bg-gray-800 text-white" />,
      badgeColor: 'bg-emerald-600',
    },
  ],
  modificar: [
    {
      numero: '1',
      titulo: 'Entrar a la opción de modificar',
      descripcion: 'Presiona "✏️ Modificar Polígonos" en la barra superior (o haz clic sobre un lote en ese modo).',
      icono: <IconoBoton texto="✏️ Modificar Polígonos" clase="bg-amber-600 text-white" />,
      badgeColor: 'bg-amber-600',
    },
    {
      numero: '2',
      titulo: 'Mover los polígonos en el mapa',
      descripcion: 'Arrastra los puntos azules para mover vértices, usa los (+) verdes para agregar puntos o clic derecho para quitar.',
      icono: (
        <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 text-lg shrink-0">
          🔵
        </span>
      ),
      badgeColor: 'bg-amber-600',
    },
    {
      numero: '3',
      titulo: 'Presionar guardar para conservar los cambios',
      descripcion: 'Haz clic en "💾 Guardar Cambios" en la barra azul para que las modificaciones queden guardadas.',
      icono: <IconoBoton texto="💾 Guardar Cambios" clase="bg-blue-600 text-white" />,
      badgeColor: 'bg-blue-600',
    },
  ],
  utilidades: [
    {
      titulo: 'Exportar KML',
      descripcion: 'Descarga el perímetro de la finca y todos sus lotes en un archivo .kml compatible con Google Earth.',
      icono: (
        <IconoBoton
          texto="📤 Exportar KML"
          clase="bg-white border border-gray-300 text-gray-800"
        />
      ),
    },
    {
      titulo: 'Importar KML / KMZ',
      descripcion: 'Carga un archivo .kml, .kmz o .xml desde Google Earth para visualizarlo y aplicarlo como finca o lote.',
      icono: (
        <IconoBoton
          texto="📥 Importar KML/KMZ"
          clase="bg-white border border-gray-300 text-gray-800"
        />
      ),
    },
    {
      titulo: 'Eliminar mapa completo',
      descripcion: 'Borra el perímetro general y todos los lotes registrados para volver a trazar la finca desde cero.',
      icono: (
        <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-red-50 border border-red-200 text-red-600 text-base shadow-sm shrink-0">
          🗑️
        </span>
      ),
    },
  ],
};

export default function GuiaVisualMapaModal({ open, onClose }: GuiaVisualMapaModalProps) {
  const [tab, setTab] = useState<TabGuia>('finca');

  if (!open) return null;

  const pasos = PASOS_POR_TAB[tab];

  return (
    <div className="fixed inset-0 bg-black/60 z-[2000] flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b bg-gray-50">
          <div>
            <h4 className="text-base font-bold text-gray-900">Guía de Uso del Mapa</h4>
            <p className="text-xs text-gray-500">
              Selecciona una sección para ver los pasos y controles correspondientes.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar guía"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-500 hover:text-gray-800 hover:bg-gray-200 text-sm font-bold transition"
          >
            ✕
          </button>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 px-5 py-3 border-b bg-white">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                tab === t.id
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Lista limpia de pasos / utilidades */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-3 bg-gray-50">
          {pasos.map((paso, idx) => (
            <div
              key={`${tab}-${idx}`}
              className="bg-white rounded-xl border border-gray-200 p-3.5 shadow-xs flex items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3 min-w-0">
                {paso.numero && (
                  <span
                    className={`shrink-0 w-6 h-6 rounded-full ${
                      paso.badgeColor || 'bg-emerald-600'
                    } text-white text-xs font-bold flex items-center justify-center mt-0.5`}
                  >
                    {paso.numero}
                  </span>
                )}
                <div className="min-w-0">
                  <h5 className="text-xs sm:text-sm font-bold text-gray-900">{paso.titulo}</h5>
                  <p className="text-xs text-gray-600 mt-0.5 leading-relaxed">
                    {paso.descripcion}
                  </p>
                </div>
              </div>
              <div className="shrink-0">{paso.icono}</div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="flex justify-end px-5 py-3 border-t bg-white">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}
