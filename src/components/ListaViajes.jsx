import { useState, useEffect, useRef } from 'react'
import { supabase } from '../lib/supabase'
import FiltroFechas, { aplicarRangoFechas } from './FiltroFechas'
import { subirKmVehiculo, llegadaAntesDeSalida, MSG_LLEGADA_ANTES, confirmarKmViaje } from '../lib/viajes'

// El input datetime-local trabaja en el huso horario del navegador;
// estas funciones convierten entre esa hora local y el UTC real que guarda Supabase.
function haciaInputLocal(fecha) {
  const d = new Date(fecha)
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 16)
}

function desdeInputLocal(value) {
  return value ? new Date(value).toISOString() : null
}

function fechaHoraLocal() {
  return haciaInputLocal(new Date())
}

function ModalEditar({ viaje, onCerrar, onGuardado }) {
  const [form, setForm] = useState({
    km_llegada: viaje.km_llegada ?? '',
    hora_llegada: viaje.hora_llegada ? haciaInputLocal(viaje.hora_llegada) : '',
    observaciones: viaje.observaciones ?? '',
  })
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState(null)

  const kmInvalido =
    form.km_llegada !== '' && Number(form.km_llegada) < Number(viaje.km_salida)

  function handleChange(e) {
    const { name, value } = e.target
    setForm(f => {
      const next = { ...f, [name]: value }
      if (name === 'km_llegada' && value && !f.hora_llegada) {
        next.hora_llegada = fechaHoraLocal()
      }
      return next
    })
  }

  async function handleGuardar() {
    setError(null)
    if (kmInvalido) {
      setError(`El km de llegada no puede ser menor al de salida (${viaje.km_salida?.toLocaleString('es-CL')}).`)
      return
    }
    if (llegadaAntesDeSalida(viaje.hora_salida, form.hora_llegada)) {
      setError(MSG_LLEGADA_ANTES)
      return
    }
    if (!confirmarKmViaje(viaje.km_salida, form.km_llegada)) return

    setGuardando(true)
    const { error: err } = await supabase
      .from('viajes')
      .update({
        km_llegada: form.km_llegada !== '' ? Number(form.km_llegada) : null,
        hora_llegada: desdeInputLocal(form.hora_llegada),
        observaciones: form.observaciones || null,
      })
      .eq('id', viaje.id)

    if (err) {
      setError('Error al guardar: ' + err.message)
      setGuardando(false)
      return
    }

    // Actualizar odómetro del vehículo
    if (form.km_llegada) {
      await subirKmVehiculo(viaje.patente, form.km_llegada)
    }

    setGuardando(false)
    onGuardado()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md">
        {/* Encabezado */}
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <div>
            <h3 className="font-semibold text-gray-800">Completar llegada</h3>
            <p className="text-xs text-gray-400 mt-0.5">
              {viaje.patente} · {viaje.destino} · Km salida: {viaje.km_salida?.toLocaleString('es-CL')}
            </p>
          </div>
          <button onClick={onCerrar} className="text-gray-400 hover:text-gray-600 text-xl leading-none">✕</button>
        </div>

        {/* Cuerpo */}
        <div className="px-5 py-4 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">Km llegada</label>
              <input
                type="number"
                name="km_llegada"
                value={form.km_llegada}
                onChange={handleChange}
                min={viaje.km_salida ?? 0}
                autoFocus
                className={`w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 ${
                  kmInvalido
                    ? 'border-red-400 focus:ring-red-300 bg-red-50'
                    : 'border-gray-300 focus:ring-brand/40'
                }`}
              />
              {kmInvalido && (
                <p className="text-xs text-red-500 mt-1">
                  Mínimo {viaje.km_salida?.toLocaleString('es-CL')} km
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">Hora llegada</label>
              <input
                type="datetime-local"
                name="hora_llegada"
                value={form.hora_llegada}
                onChange={handleChange}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-600 mb-1">Observaciones</label>
            <textarea
              name="observaciones"
              value={form.observaciones}
              onChange={handleChange}
              rows={2}
              placeholder="Notas del viaje..."
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40 resize-none"
            />
          </div>

          {error && (
            <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}
        </div>

        {/* Pie */}
        <div className="flex justify-end gap-2 px-5 py-4 border-t">
          <button
            onClick={onCerrar}
            className="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50"
          >
            Cancelar
          </button>
          <button
            onClick={handleGuardar}
            disabled={guardando || kmInvalido}
            className="px-4 py-2 text-sm rounded-lg bg-brand text-white font-medium hover:bg-brand-dark disabled:opacity-50"
          >
            {guardando ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </div>
    </div>
  )
}

const POR_PAGINA = 10

function BotonPagina({ onClick, disabled, label, children }) {
  return (
    <button onClick={onClick} disabled={disabled} aria-label={label} title={label}
      className="px-2.5 py-1 rounded-lg border border-gray-300 text-gray-600 text-xs hover:bg-gray-50 disabled:opacity-40 disabled:hover:bg-transparent">
      {children}
    </button>
  )
}

export default function ListaViajes() {
  const [viajes, setViajes] = useState([])
  const [cargando, setCargando] = useState(true)
  const [filtroPatente, setFiltroPatente] = useState('')
  const [filtroChofer, setFiltroChofer] = useState('')
  const [viajeEditando, setViajeEditando] = useState(null)
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [pagina, setPagina] = useState(1)
  const consultaActual = useRef(0)

  // Al cambiar un filtro se vuelve a la primera página.
  useEffect(() => { setPagina(1) }, [filtroPatente, filtroChofer, desde, hasta])

  useEffect(() => {
    cargarViajes()
  }, [desde, hasta])

  async function cargarViajes() {
    if (desde && hasta && hasta < desde) return
    const n = ++consultaActual.current
    setCargando(true)
    // Trae todos los viajes, de a 1000 (límite de Supabase por consulta).
    const todos = []
    for (let inicio = 0; ; inicio += 1000) {
      const { data, error } = await aplicarRangoFechas(
        supabase
          .from('viajes')
          .select('*, choferes!chofer_id (nombre, rut), chofer2:choferes!chofer2_id (nombre)')
          .order('hora_salida', { ascending: false })
          .order('id', { ascending: true })
          .range(inicio, inicio + 999),
        desde, hasta, false
      )
      if (n !== consultaActual.current) return // llegó una consulta más nueva
      if (error || !data) break
      todos.push(...data)
      if (data.length < 1000) break
    }
    setViajes(todos)
    setCargando(false)
  }

  const viajesFiltrados = viajes.filter(v => {
    const matchPatente = !filtroPatente || v.patente?.toLowerCase().includes(filtroPatente.toLowerCase())
    const matchChofer = !filtroChofer || v.choferes?.nombre?.toLowerCase().includes(filtroChofer.toLowerCase())
    return matchPatente && matchChofer
  })

  const totalPaginas = Math.max(1, Math.ceil(viajesFiltrados.length / POR_PAGINA))
  const paginaActual = Math.min(pagina, totalPaginas)
  const primero = (paginaActual - 1) * POR_PAGINA
  const viajesPagina = viajesFiltrados.slice(primero, primero + POR_PAGINA)

  if (cargando && viajes.length === 0 && !desde && !hasta) {
    return <div className="flex justify-center py-16 text-gray-400 text-sm">Cargando historial...</div>
  }

  return (
    <div className="space-y-4">
      {viajeEditando && (
        <ModalEditar
          viaje={viajeEditando}
          onCerrar={() => setViajeEditando(null)}
          onGuardado={() => { setViajeEditando(null); cargarViajes() }}
        />
      )}

      <div className="flex flex-col md:flex-row gap-3">
        <h2 className="text-lg font-semibold text-gray-700 flex-1">Historial de viajes</h2>
        <input
          type="text"
          placeholder="Filtrar por patente..."
          value={filtroPatente}
          onChange={e => setFiltroPatente(e.target.value)}
          className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40 w-full md:w-48"
        />
        <input
          type="text"
          placeholder="Filtrar por chofer..."
          value={filtroChofer}
          onChange={e => setFiltroChofer(e.target.value)}
          className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40 w-full md:w-48"
        />
      </div>

      <FiltroFechas desde={desde} hasta={hasta} cantidad={viajes.length} todos
        onCambiar={(d, h) => { setDesde(d); setHasta(h) }} />

      {viajesFiltrados.length === 0 ? (
        <div className="bg-white rounded-xl shadow p-8 text-center text-gray-400 text-sm">
          {cargando ? 'Cargando...' : (desde || hasta) ? 'No hay viajes en esas fechas.' : 'No hay viajes registrados.'}
        </div>
      ) : (
        <div className={`overflow-x-auto bg-white rounded-xl shadow ${cargando ? 'opacity-50' : ''}`}>
          <table className="min-w-[900px] w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                <th className="px-4 py-3 whitespace-nowrap">Fecha salida</th>
                <th className="px-4 py-3 whitespace-nowrap">Patente</th>
                <th className="px-4 py-3 whitespace-nowrap">Chofer</th>
                <th className="px-4 py-3 whitespace-nowrap">Destino</th>
                <th className="px-4 py-3 whitespace-nowrap">Km salida</th>
                <th className="px-4 py-3 whitespace-nowrap">Km llegada</th>
                <th className="px-4 py-3 whitespace-nowrap">Recorrido</th>
                <th className="px-4 py-3 whitespace-nowrap">Motivo</th>
                <th className="px-4 py-3 whitespace-nowrap">N° Guía</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {viajesPagina.map(v => {
                const kmRecorrido = v.km_llegada && v.km_salida ? v.km_llegada - v.km_salida : null
                const sinLlegada = !v.km_llegada
                return (
                  <tr key={v.id} className={`hover:bg-gray-50 transition-colors ${sinLlegada ? 'bg-amber-50' : ''}`}>
                    <td className="px-4 py-3 whitespace-nowrap text-gray-600">
                      {v.hora_salida
                        ? new Date(v.hora_salida).toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' })
                        : '—'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-semibold text-brand">{v.patente}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {v.choferes?.nombre || '—'}
                      {v.chofer2?.nombre && <span className="text-gray-400 text-xs block">+{v.chofer2.nombre}</span>}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{v.destino}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-right">{v.km_salida?.toLocaleString('es-CL')}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-right">
                      {v.km_llegada?.toLocaleString('es-CL') || (
                        <span className="text-amber-500 font-medium">Pendiente</span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right font-medium text-green-700">
                      {kmRecorrido != null ? `${kmRecorrido.toLocaleString('es-CL')} km` : '—'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-gray-500">{v.motivo || '—'}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-gray-500">{v.numero_guia || '—'}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <button
                        onClick={() => setViajeEditando(v)}
                        className="text-xs px-2 py-1 rounded border border-gray-300 text-gray-500 hover:bg-gray-100 hover:text-gray-700 transition-colors"
                      >
                        Editar
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {viajesFiltrados.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-gray-400">
            {viajesFiltrados.length > POR_PAGINA
              ? `${primero + 1}–${primero + viajesPagina.length} de ${viajesFiltrados.length} viajes`
              : `${viajesFiltrados.length} viaje${viajesFiltrados.length !== 1 ? 's' : ''}`}
          </p>
          {totalPaginas > 1 && (
            <div className="flex items-center gap-1 text-sm">
              <BotonPagina onClick={() => setPagina(1)} disabled={paginaActual === 1} label="Primera página">«</BotonPagina>
              <BotonPagina onClick={() => setPagina(paginaActual - 1)} disabled={paginaActual === 1} label="Página anterior">‹ Anterior</BotonPagina>
              <span className="px-2 text-xs text-gray-500 tabular-nums whitespace-nowrap">Página {paginaActual} de {totalPaginas}</span>
              <BotonPagina onClick={() => setPagina(paginaActual + 1)} disabled={paginaActual === totalPaginas} label="Página siguiente">Siguiente ›</BotonPagina>
              <BotonPagina onClick={() => setPagina(totalPaginas)} disabled={paginaActual === totalPaginas} label="Última página">»</BotonPagina>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
