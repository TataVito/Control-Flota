import { useEffect, useMemo, useState } from 'react'
import { traerTodo } from '../../lib/respaldo'

// Un solo color para todas las barras (cada gráfico es una sola serie).
const AZUL = '#2370cd'
const AZUL_HOVER = '#1b64be'
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const num = n => Math.round(n).toLocaleString('es-CL')

const PERIODOS = [
  { id: 'mes', label: 'Este mes' },
  { id: 'mes_ant', label: 'Mes anterior' },
  { id: '3m', label: 'Últimos 3 meses' },
  { id: 'anio', label: 'Este año' },
  { id: 'todo', label: 'Todo' },
]

function rango(id) {
  const hoy = new Date()
  const y = hoy.getFullYear(), m = hoy.getMonth()
  switch (id) {
    case 'mes': return [new Date(y, m, 1), null]
    case 'mes_ant': return [new Date(y, m - 1, 1), new Date(y, m, 1)]
    case '3m': return [new Date(y, m - 2, 1), null]
    case 'anio': return [new Date(y, 0, 1), null]
    default: return [null, null]
  }
}

const fmtDia = d => `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}`
const fmtMes = d => `${MESES[d.getMonth()]} ${d.getFullYear()}`

const kmDe = v => (v.km_llegada != null && v.km_salida != null && v.km_llegada >= v.km_salida) ? v.km_llegada - v.km_salida : null

// ── Tooltip ────────────────────────────────────────────────────────────────
function useTooltip() {
  const [tip, setTip] = useState(null)
  const bind = texto => ({
    onMouseMove: e => setTip({ x: e.clientX, y: e.clientY, texto }),
    onMouseLeave: () => setTip(null),
    onClick: e => setTip({ x: e.clientX, y: e.clientY, texto }),
  })
  const nodo = tip && (
    <div className="fixed z-50 pointer-events-none bg-gray-900 text-white text-xs rounded-md px-2.5 py-1.5 shadow-lg whitespace-pre-line"
      style={{ left: Math.min(tip.x + 12, window.innerWidth - 200), top: tip.y + 14 }}>
      {tip.texto}
    </div>
  )
  return [bind, nodo, () => setTip(null)]
}

// ── Piezas ─────────────────────────────────────────────────────────────────
function Kpi({ label, valor, sub, alerta }) {
  return (
    <div className="bg-white rounded-xl shadow p-4">
      <p className="text-xs font-medium text-gray-500">{label}</p>
      <p className={`text-2xl font-bold mt-1 tabular-nums ${alerta ? 'text-amber-600' : 'text-gray-800'}`}>{valor}</p>
      {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
    </div>
  )
}

function Tarjeta({ titulo, sub, periodo, children }) {
  return (
    <div className="bg-white rounded-xl shadow p-4 space-y-3 min-w-0">
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h4 className="text-sm font-semibold text-gray-700">{titulo}</h4>
          {periodo && <span className="text-[11px] text-gray-500 bg-gray-100 rounded-full px-2 py-0.5">{periodo}</span>}
        </div>
        {sub && <p className="text-xs text-gray-400">{sub}</p>}
      </div>
      {children}
    </div>
  )
}

// Columnas verticales (meses, días de la semana).
function Columnas({ datos, bind, formato = num }) {
  const max = Math.max(1, ...datos.map(d => d.valor))
  if (!datos.length) return <p className="text-sm text-gray-400">Sin datos en el período.</p>
  return (
    <div className="flex items-end gap-1 h-44 border-b border-gray-200 pt-5">
      {datos.map(d => (
        <div key={d.key} className="flex-1 min-w-0 h-full flex flex-col justify-end items-center group cursor-default" {...bind(d.tip)}>
          <span className="text-[10px] text-gray-500 tabular-nums mb-1">{d.valor ? formato(d.valor) : ''}</span>
          <div className="w-full max-w-[28px] rounded-t transition-colors"
            style={{ height: `${(d.valor / max) * 100}%`, minHeight: d.valor ? 2 : 0, background: AZUL }}
            onMouseEnter={e => (e.currentTarget.style.background = AZUL_HOVER)}
            onMouseLeave={e => (e.currentTarget.style.background = AZUL)} />
        </div>
      ))}
    </div>
  )
}
function EtiquetasColumnas({ datos }) {
  return (
    <div className="flex gap-1 -mt-2">
      {datos.map(d => <span key={d.key} className="flex-1 min-w-0 text-center text-[10px] text-gray-500 truncate">{d.label}</span>)}
    </div>
  )
}

// Barras horizontales ordenadas (vehículos, choferes, motivos, destinos).
function Barras({ datos, bind, formato = num, vacio = 'Sin datos en el período.' }) {
  const max = Math.max(1, ...datos.map(d => d.valor))
  if (!datos.length) return <p className="text-sm text-gray-400">{vacio}</p>
  return (
    <div className="space-y-2">
      {datos.map(d => (
        <div key={d.key} className="flex items-center gap-2 text-xs cursor-default" {...bind(d.tip)}>
          <span className="w-24 sm:w-32 shrink-0 truncate text-gray-600" title={d.label}>{d.label}</span>
          <div className="flex-1 min-w-0 h-3">
            <div className="h-3 rounded-r" style={{ width: `${Math.max((d.valor / max) * 100, d.valor ? 1 : 0)}%`, background: AZUL }} />
          </div>
          <span className="w-16 shrink-0 text-right tabular-nums text-gray-700">{formato(d.valor)}</span>
        </div>
      ))}
    </div>
  )
}

function agrupar(lista, clave) {
  const m = new Map()
  for (const v of lista) {
    const k = clave(v)
    if (k == null || k === '') continue
    const g = m.get(k) || { viajes: 0, km: 0 }
    g.viajes++
    g.km += kmDe(v) || 0
    m.set(k, g)
  }
  return [...m.entries()].map(([k, g]) => ({ k, ...g }))
}

// ── Panel ──────────────────────────────────────────────────────────────────
export default function Panel() {
  const [viajes, setViajes] = useState([])
  const [choferes, setChoferes] = useState([])
  const [vehiculos, setVehiculos] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [periodo, setPeriodo] = useState('todo')
  const [patente, setPatente] = useState('')
  const [bind, tooltip, ocultar] = useTooltip()

  useEffect(() => {
    Promise.all([
      traerTodo('viajes', 'patente, chofer_id, km_salida, km_llegada, hora_salida, destino, motivo', 'hora_salida'),
      traerTodo('choferes', 'id, nombre'),
      traerTodo('vehiculos', 'patente, tipo'),
    ]).then(([vj, ch, vh]) => { setViajes(vj); setChoferes(ch); setVehiculos(vh) })
      .catch(e => setError(e.message))
      .finally(() => setCargando(false))
  }, [])

  useEffect(() => {
    window.addEventListener('scroll', ocultar, { passive: true })
    return () => window.removeEventListener('scroll', ocultar)
  }, [])

  const r = useMemo(() => {
    const [desde, hasta] = rango(periodo)
    const lista = viajes.filter(v => {
      const f = new Date(v.hora_salida)
      return (!desde || f >= desde) && (!hasta || f < hasta) && (!patente || v.patente === patente)
    })
    const nombre = Object.fromEntries(choferes.map(c => [c.id, c.nombre]))
    const cerrados = lista.filter(v => kmDe(v) != null)
    const kmTotal = cerrados.reduce((s, v) => s + kmDe(v), 0)

    // Meses continuos dentro del período
    const meses = []
    if (lista.length || desde) {
      const ini = desde || new Date(lista[0].hora_salida)
      const fin = hasta ? new Date(hasta.getFullYear(), hasta.getMonth() - 1, 1) : new Date()
      for (let d = new Date(ini.getFullYear(), ini.getMonth(), 1); d <= fin; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
        meses.push({ key: `${d.getFullYear()}-${d.getMonth()}`, label: `${MESES[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`, viajes: 0, km: 0 })
      }
    }
    const idxMes = Object.fromEntries(meses.map((m, i) => [m.key, i]))
    const dias = DIAS.map((label, i) => ({ key: i, label, viajes: 0 }))
    for (const v of lista) {
      const f = new Date(v.hora_salida)
      const i = idxMes[`${f.getFullYear()}-${f.getMonth()}`]
      if (i != null) { meses[i].viajes++; meses[i].km += kmDe(v) || 0 }
      dias[(f.getDay() + 6) % 7].viajes++
    }

    const tipoDe = Object.fromEntries(vehiculos.map(v => [v.patente, v.tipo]))
    const porVehiculo = agrupar(lista, v => v.patente).sort((a, b) => b.km - a.km)
    const porChofer = agrupar(lista, v => nombre[v.chofer_id] || null).sort((a, b) => b.viajes - a.viajes)
    const porMotivo = agrupar(lista, v => v.motivo || 'Sin motivo').sort((a, b) => b.viajes - a.viajes)
    const normal = s => (s || '').trim().replace(/\s+/g, ' ')
    const destinos = new Map()
    for (const v of lista) {
      const d = normal(v.destino)
      if (!d) continue
      const k = d.toLowerCase()
      const g = destinos.get(k) || { label: d, viajes: 0 }
      g.viajes++
      destinos.set(k, g)
    }
    const porDestino = [...destinos.values()].sort((a, b) => b.viajes - a.viajes)

    // Fechas reales que cubre lo que se muestra (para rotular los gráficos).
    const ini = desde || (lista.length ? new Date(lista[0].hora_salida) : null)
    const fin = hasta ? new Date(hasta.getTime() - 86400000) : new Date()
    let textoPeriodo = 'Sin viajes'
    if (ini) {
      if (periodo === 'mes' || periodo === 'mes_ant') textoPeriodo = fmtMes(ini)
      else textoPeriodo = `${fmtDia(ini)} – ${fmtDia(fin)}`
    }
    const etiqueta = patente ? `${textoPeriodo} · ${patente}` : textoPeriodo

    // Promedio mensual por vehículo: km del período ÷ meses desde su primer viaje del período
    // hasta el último mes del período (cuenta también los meses en que no salió).
    const nMes = d => d.getFullYear() * 12 + d.getMonth()
    const primerMes = {}
    for (const v of lista) if (primerMes[v.patente] == null) primerMes[v.patente] = nMes(new Date(v.hora_salida))
    const promedioMensual = porVehiculo.map(g => {
      const meses = Math.max(1, nMes(fin) - primerMes[g.k] + 1)
      return { ...g, meses, promedio: g.km / meses }
    }).sort((a, b) => b.promedio - a.promedio)

    return {
      textoPeriodo, etiqueta,
      total: lista.length, cerrados: cerrados.length, kmTotal,
      promedio: cerrados.length ? kmTotal / cerrados.length : 0,
      abiertos: lista.filter(v => v.km_llegada == null).length,
      vehiculosUsados: porVehiculo.length, choferesConViajes: porChofer.length,
      meses, dias, porVehiculo, promedioMensual, porChofer, porMotivo, porDestino, tipoDe,
    }
  }, [viajes, choferes, vehiculos, periodo, patente])

  if (cargando) return <p className="text-center text-gray-400 py-12">Cargando datos…</p>
  if (error) return <p className="text-sm text-red-600">{error}</p>

  const plural = (n, s, p) => `${num(n)} ${n === 1 ? s : p}`
  const topDestinos = r.porDestino.slice(0, 8)

  return (
    <div className="space-y-4">
      {tooltip}

      {/* Filtros en una fila */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1 bg-gray-100 rounded-lg p-1">
          {PERIODOS.map(p => (
            <button key={p.id} onClick={() => setPeriodo(p.id)}
              className={`px-3 py-1 rounded-md text-xs font-medium ${periodo === p.id ? 'bg-white text-brand shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
              {p.label}
            </button>
          ))}
        </div>
        <select value={patente} onChange={e => setPatente(e.target.value)}
          className="border border-gray-300 rounded-lg px-2 py-1.5 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-brand/40">
          <option value="">Todos los vehículos</option>
          {vehiculos.map(v => <option key={v.patente} value={v.patente}>{v.patente}</option>)}
        </select>
      </div>

      <p className="text-sm text-gray-600">
        Período: <b className="font-semibold text-gray-800">{r.textoPeriodo}</b>
        <span className="text-gray-400"> · {patente ? `solo ${patente}` : 'todos los vehículos'}</span>
      </p>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi label="Viajes" valor={num(r.total)} sub={`${plural(r.vehiculosUsados, 'vehículo', 'vehículos')} · ${plural(r.choferesConViajes, 'chofer', 'choferes')}`} />
        <Kpi label="Km recorridos" valor={num(r.kmTotal)} sub={`en ${plural(r.cerrados, 'viaje cerrado', 'viajes cerrados')}`} />
        <Kpi label="Promedio por viaje" valor={`${num(r.promedio)} km`} />
        <Kpi label="Sin cerrar" valor={num(r.abiertos)} sub="viajes sin km de llegada" alerta={r.abiertos > 0} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Tarjeta periodo={r.etiqueta} titulo="Viajes por mes">
          <Columnas bind={bind} datos={r.meses.map(m => ({ key: m.key, label: m.label, valor: m.viajes, tip: `${m.label}\n${plural(m.viajes, 'viaje', 'viajes')}\n${num(m.km)} km` }))} />
          <EtiquetasColumnas datos={r.meses} />
        </Tarjeta>
        <Tarjeta periodo={r.etiqueta} titulo="Km recorridos por mes">
          <Columnas bind={bind} datos={r.meses.map(m => ({ key: m.key, label: m.label, valor: m.km, tip: `${m.label}\n${num(m.km)} km\n${plural(m.viajes, 'viaje', 'viajes')}` }))} />
          <EtiquetasColumnas datos={r.meses} />
        </Tarjeta>

        <Tarjeta periodo={r.etiqueta} titulo="Km por vehículo" sub="Toca una barra para ver el detalle">
          <Barras bind={bind} datos={r.porVehiculo.map(g => ({ key: g.k, label: g.k, valor: g.km,
            tip: `${g.k}${r.tipoDe[g.k] ? ' · ' + r.tipoDe[g.k] : ''}\n${num(g.km)} km · ${plural(g.viajes, 'viaje', 'viajes')}` }))} />
        </Tarjeta>
        <Tarjeta periodo={r.etiqueta} titulo="Promedio mensual de km por vehículo" sub="Km recorridos ÷ meses (desde su primer viaje del período)">
          <Barras bind={bind} datos={r.promedioMensual.map(g => ({ key: g.k, label: g.k, valor: g.promedio,
            tip: `${g.k}${r.tipoDe[g.k] ? ' · ' + r.tipoDe[g.k] : ''}
${num(g.promedio)} km al mes
${num(g.km)} km en ${plural(g.meses, 'mes', 'meses')}` }))} />
        </Tarjeta>
        <Tarjeta periodo={r.etiqueta} titulo="Viajes por chofer" sub="Chofer principal del viaje">
          <Barras bind={bind} datos={r.porChofer.map(g => ({ key: g.k, label: g.k, valor: g.viajes,
            tip: `${g.k}\n${plural(g.viajes, 'viaje', 'viajes')} · ${num(g.km)} km` }))} />
        </Tarjeta>

        <Tarjeta periodo={r.etiqueta} titulo="Motivo de los viajes">
          <Barras bind={bind} datos={r.porMotivo.map(g => ({ key: g.k, label: g.k, valor: g.viajes,
            tip: `${g.k}\n${plural(g.viajes, 'viaje', 'viajes')} (${Math.round(g.viajes / r.total * 100)}%)\n${num(g.km)} km` }))} />
        </Tarjeta>
        <Tarjeta periodo={r.etiqueta} titulo="Destinos más frecuentes" sub={r.porDestino.length > 8 ? `8 de ${r.porDestino.length} destinos distintos` : null}>
          <Barras bind={bind} datos={topDestinos.map(g => ({ key: g.label, label: g.label, valor: g.viajes,
            tip: `${g.label}\n${plural(g.viajes, 'viaje', 'viajes')}` }))} />
        </Tarjeta>

        <Tarjeta periodo={r.etiqueta} titulo="Viajes por día de la semana" sub="Según la hora de salida">
          <Columnas bind={bind} datos={r.dias.map(d => ({ key: d.key, label: d.label, valor: d.viajes, tip: `${d.label}\n${plural(d.viajes, 'viaje', 'viajes')}` }))} />
          <EtiquetasColumnas datos={r.dias} />
        </Tarjeta>
      </div>
    </div>
  )
}
