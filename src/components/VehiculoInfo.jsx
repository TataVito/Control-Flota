function Campo({ label, valor }) {
  if (!valor && valor !== 0) return null
  return (
    <div>
      <p className="text-xs text-gray-500">{label}</p>
      <p className="text-sm font-medium text-gray-800">{valor}</p>
    </div>
  )
}

function alertaVencimiento(fecha) {
  if (!fecha) return null
  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  const venc = new Date(fecha + 'T00:00:00')
  const dias = Math.floor((venc - hoy) / 86400000)
  if (dias < 0) return 'vencido'
  if (dias <= 30) return 'próximo'
  return null
}

function BadgeFecha({ label, fecha }) {
  if (!fecha) return null
  const alerta = alertaVencimiento(fecha)
  const color =
    alerta === 'vencido'
      ? 'bg-red-100 text-red-700 border-red-200'
      : alerta === 'próximo'
      ? 'bg-yellow-100 text-yellow-700 border-yellow-200'
      : 'bg-green-50 text-green-700 border-green-200'

  return (
    <div className={`border rounded-lg px-3 py-2 ${color}`}>
      <p className="text-xs font-medium">{label}</p>
      <p className="text-sm font-bold">{new Date(fecha + 'T00:00:00').toLocaleDateString('es-CL')}</p>
      {alerta && (
        <p className="text-xs mt-0.5 font-semibold uppercase tracking-wide">{alerta}</p>
      )}
    </div>
  )
}

function calcularVencimientoKm(vehiculo, campoUltimo, campoIntervalo) {
  const km_actuales = vehiculo.km_actuales
  const km_ultimo = vehiculo[campoUltimo]
  const intervalo = vehiculo[campoIntervalo]
  if (km_actuales == null || km_ultimo == null || !intervalo) return null
  const faltan = km_ultimo + intervalo - km_actuales
  const estado = faltan <= 0 ? 'vencido' : faltan <= 1000 ? 'próximo' : null
  return { faltan, estado }
}

function BadgeKm({ label, vehiculo, campoUltimo, campoIntervalo }) {
  const info = calcularVencimientoKm(vehiculo, campoUltimo, campoIntervalo)
  if (!info) return null
  const { faltan, estado } = info
  const color =
    estado === 'vencido'
      ? 'bg-red-100 text-red-700 border-red-200'
      : estado === 'próximo'
      ? 'bg-yellow-100 text-yellow-700 border-yellow-200'
      : 'bg-green-50 text-green-700 border-green-200'

  return (
    <div className={`border rounded-lg px-3 py-2 ${color}`}>
      <p className="text-xs font-medium">{label}</p>
      <p className="text-sm font-bold">
        {faltan <= 0
          ? `Vencido hace ${Math.abs(faltan).toLocaleString('es-CL')} km`
          : `Faltan ${faltan.toLocaleString('es-CL')} km`}
      </p>
      {estado && <p className="text-xs mt-0.5 font-semibold uppercase tracking-wide">{estado}</p>}
    </div>
  )
}

export default function VehiculoInfo({ vehiculo }) {
  return (
    <div className="bg-brand-50 border border-brand-100 rounded-xl p-4 space-y-4">
      <h3 className="text-sm font-semibold text-brand uppercase tracking-wide">
        Datos del vehículo
      </h3>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Campo label="Patente" valor={vehiculo.patente} />
        <Campo label="Marca" valor={vehiculo.marca} />
        <Campo label="Modelo" valor={vehiculo.modelo} />
        <Campo label="Año" valor={vehiculo.anio} />
        <Campo label="Color" valor={vehiculo.color} />
        <Campo label="Tipo" valor={vehiculo.tipo} />
        <Campo label="Km actuales" valor={vehiculo.km_actuales?.toLocaleString('es-CL')} />
        <Campo label="Capacidad" valor={vehiculo.capacidad ? `${vehiculo.capacidad} personas` : null} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <BadgeFecha label="Vencimiento seguro (SOAP)" fecha={vehiculo.vencimiento_seguro} />
        <BadgeFecha label="Revisión técnica" fecha={vehiculo.vencimiento_revision_tecnica} />
        <BadgeFecha label="Permiso de circulación" fecha={vehiculo.vencimiento_permiso_circulacion} />
        <BadgeFecha label="Revisión de gases" fecha={vehiculo.vencimiento_revision_gases} />
        <BadgeKm label="Cambio de aceite" vehiculo={vehiculo}
          campoUltimo="km_ultimo_cambio_aceite" campoIntervalo="intervalo_cambio_aceite" />
        <BadgeKm label="Filtro de aceite" vehiculo={vehiculo}
          campoUltimo="km_ultimo_cambio_filtro_aceite" campoIntervalo="intervalo_cambio_filtro_aceite" />
        <BadgeKm label="Filtro de aire" vehiculo={vehiculo}
          campoUltimo="km_ultimo_cambio_filtro_aire" campoIntervalo="intervalo_cambio_filtro_aire" />
        <BadgeKm label="Filtro de polen" vehiculo={vehiculo}
          campoUltimo="km_ultimo_cambio_filtro_polen" campoIntervalo="intervalo_cambio_filtro_polen" />
      </div>
    </div>
  )
}
