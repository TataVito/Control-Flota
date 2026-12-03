import { useState } from 'react'
import GestionVehiculos from './admin/GestionVehiculos'
import GestionChoferes from './admin/GestionChoferes'
import GestionViajes from './admin/GestionViajes'
import Reporte from './admin/Reporte'
import Panel from './admin/Panel'
import Respaldo from './admin/Respaldo'
import UnirDestinos from './admin/UnirDestinos'

const TABS = [
  { id: 'panel',     label: 'Panel' },
  { id: 'vehiculos', label: 'Vehículos' },
  { id: 'choferes',  label: 'Choferes' },
  { id: 'viajes',    label: 'Viajes' },
  { id: 'destinos',  label: 'Destinos' },
  { id: 'reporte',   label: 'Reporte' },
  { id: 'respaldo',  label: 'Respaldo' },
]

export default function Admin({ onCerrarSesion }) {
  const [tab, setTab] = useState('panel')

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-gray-700">Administración</h2>
        <button
          onClick={onCerrarSesion}
          className="text-xs text-gray-400 hover:text-brand transition-colors"
        >
          Cerrar sesión
        </button>
      </div>

      {/* Sub-tabs */}
      <div className="flex gap-1 bg-gray-100 rounded-lg p-1 w-fit max-w-full overflow-x-auto">
        {TABS.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3 sm:px-4 py-1.5 rounded-md text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
              tab === t.id
                ? 'bg-white text-brand shadow-sm'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'panel'     && <Panel />}
      {tab === 'vehiculos' && <GestionVehiculos />}
      {tab === 'choferes'  && <GestionChoferes />}
      {tab === 'viajes'    && <GestionViajes />}
      {tab === 'destinos'  && <UnirDestinos />}
      {tab === 'reporte'   && <Reporte />}
      {tab === 'respaldo'  && <Respaldo />}
    </div>
  )
}
