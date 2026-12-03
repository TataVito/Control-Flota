import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { traerTodo } from '../../lib/respaldo'
import { olvidarDestinos } from '../CampoDestino'

const normal = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/\s+/g, ' ')
const limpio = s => (s || '').trim().replace(/\s+/g, ' ')

function distancia(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 99
  const fila = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    let previo = fila[0]
    fila[0] = i
    for (let j = 1; j <= b.length; j++) {
      const t = fila[j]
      fila[j] = Math.min(fila[j] + 1, fila[j - 1] + 1, previo + (a[i - 1] === b[j - 1] ? 0 : 1))
      previo = t
    }
  }
  return fila[b.length]
}

// Agrupa destinos que se parecen (mismo texto sin tildes/mayúsculas, o 1-2 letras de diferencia).
function posiblesDuplicados(destinos) {
  const padre = destinos.map((_, i) => i)
  const raiz = i => (padre[i] === i ? i : (padre[i] = raiz(padre[i])))
  for (let i = 0; i < destinos.length; i++) {
    for (let j = i + 1; j < destinos.length; j++) {
      const a = destinos[i].n, b = destinos[j].n
      if (a.length < 4 || b.length < 4) continue
      const tope = Math.min(a.length, b.length) >= 10 ? 2 : 1
      if (a === b || distancia(a, b) <= tope) padre[raiz(i)] = raiz(j)
    }
  }
  const grupos = new Map()
  destinos.forEach((d, i) => {
    const r = raiz(i)
    grupos.set(r, [...(grupos.get(r) || []), d])
  })
  return [...grupos.values()]
    .filter(g => g.length > 1)
    .map(g => g.sort((a, b) => b.total - a.total))
    .sort((a, b) => b.reduce((s, d) => s + d.total, 0) - a.reduce((s, d) => s + d.total, 0))
}

export default function UnirDestinos() {
  const [viajes, setViajes] = useState([])
  const [cargando, setCargando] = useState(true)
  const [buscar, setBuscar] = useState('')
  const [elegidos, setElegidos] = useState([])   // textos (limpios) seleccionados
  const [nombreFinal, setNombreFinal] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState(null)

  async function cargar() {
    setCargando(true)
    try {
      setViajes(await traerTodo('viajes', 'id, destino'))
    } catch (e) {
      setAviso({ tipo: 'error', texto: e.message })
    }
    setCargando(false)
  }
  useEffect(() => { cargar() }, [])

  // Destinos distintos (texto limpio), con las formas exactas guardadas en la base.
  const destinos = useMemo(() => {
    const m = new Map()
    for (const v of viajes) {
      const d = limpio(v.destino)
      if (!d) continue
      const g = m.get(d) || { d, n: normal(d), total: 0, crudos: new Set() }
      g.total++
      g.crudos.add(v.destino)
      m.set(d, g)
    }
    return [...m.values()].sort((a, b) => b.total - a.total || a.d.localeCompare(b.d))
  }, [viajes])

  const duplicados = useMemo(() => posiblesDuplicados(destinos), [destinos])
  const porTexto = useMemo(() => Object.fromEntries(destinos.map(d => [d.d, d])), [destinos])

  const filtrados = useMemo(() => {
    const q = normal(buscar)
    return q ? destinos.filter(d => d.n.includes(q)) : destinos
  }, [buscar, destinos])

  const viajesElegidos = elegidos.reduce((s, d) => s + (porTexto[d]?.total || 0), 0)

  function alternar(d) {
    setAviso(null)
    const nueva = elegidos.includes(d) ? elegidos.filter(x => x !== d) : [...elegidos, d]
    setElegidos(nueva)
    // Propone el más usado; si ya escribieron otro nombre, lo respeta.
    const masUsado = [...nueva].sort((a, b) => (porTexto[b]?.total || 0) - (porTexto[a]?.total || 0))[0] || ''
    if (!nombreFinal || nombreFinal === d || !nueva.length) setNombreFinal(masUsado)
  }

  function revisarGrupo(g) {
    setAviso(null)
    setElegidos(g.map(d => d.d))
    setNombreFinal(g[0].d)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function unir() {
    const final = limpio(nombreFinal)
    if (!final) return setAviso({ tipo: 'error', texto: 'Escribe cómo debe quedar el destino.' })
    const cambian = elegidos.filter(d => d !== final || [...porTexto[d].crudos].some(c => c !== final))
    if (!cambian.length) return setAviso({ tipo: 'error', texto: 'No hay nada que cambiar.' })
    const crudos = cambian.flatMap(d => [...porTexto[d].crudos]).filter(c => c !== final)
    const n = viajes.filter(v => crudos.includes(v.destino)).length
    const lista = elegidos.filter(d => d !== final).map(d => `«${d}»`).join(', ')
    if (!confirm(`Se cambiará el destino de ${n} ${n === 1 ? 'viaje' : 'viajes'}${lista ? ':\n\n' + lista : ''}\n\n→ «${final}»\n\n¿Continuar?`)) return

    setGuardando(true)
    const { data, error } = await supabase.from('viajes').update({ destino: final }).in('destino', crudos).select('id')
    setGuardando(false)
    if (error) return setAviso({ tipo: 'error', texto: 'No se pudo guardar: ' + error.message })
    if (!data?.length) return setAviso({ tipo: 'error', texto: 'No se cambió ningún viaje. Cierra sesión en Administración, vuelve a entrar e inténtalo de nuevo.' })
    olvidarDestinos()
    setAviso({ tipo: 'ok', texto: `Listo: ${data.length} viajes ahora dicen «${final}».` })
    setElegidos([])
    setNombreFinal('')
    await cargar()
  }

  if (cargando && !viajes.length) return <p className="text-center text-gray-400 py-12">Cargando destinos…</p>

  const inputCls = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40'

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl shadow p-4 space-y-3">
        <div>
          <h3 className="font-semibold text-gray-700">Unir destinos</h3>
          <p className="text-sm text-gray-500">
            Marca los destinos que son el mismo lugar, elige cómo debe quedar escrito y pulsa «Unir».
            Los viajes se actualizan y en el Panel se suman en una sola barra.
          </p>
        </div>

        {elegidos.length > 0 ? (
          <div className="border border-brand-100 bg-brand-50 rounded-lg p-3 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {elegidos.map(d => (
                <span key={d} className="inline-flex items-center gap-1 bg-white border border-gray-200 rounded-full pl-2.5 pr-1 py-0.5 text-xs text-gray-700">
                  {d} <span className="text-gray-400">({porTexto[d]?.total})</span>
                  <button onClick={() => alternar(d)} className="w-5 h-5 rounded-full hover:bg-gray-100 text-gray-400" aria-label={`Quitar ${d}`}>×</button>
                </span>
              ))}
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Debe quedar como</label>
              <input value={nombreFinal} onChange={e => setNombreFinal(e.target.value)} className={inputCls} list="opciones-final" />
              <datalist id="opciones-final">{elegidos.map(d => <option key={d} value={d} />)}</datalist>
              <p className="text-xs text-gray-400 mt-1">Puedes corregirlo, por ejemplo «Francisco Zelada».</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={unir} disabled={guardando}
                className="px-4 py-2 rounded-lg bg-brand hover:bg-brand-dark text-white text-sm font-medium disabled:opacity-60">
                {guardando ? 'Guardando…' : elegidos.length === 1 ? `Renombrar (${viajesElegidos} viajes)` : `Unir ${elegidos.length} destinos (${viajesElegidos} viajes)`}
              </button>
              <button onClick={() => { setElegidos([]); setNombreFinal('') }}
                className="px-4 py-2 rounded-lg border border-gray-300 text-gray-600 text-sm hover:bg-gray-50">Cancelar</button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-gray-400">Marca uno o más destinos en la lista de abajo, o revisa un posible duplicado.</p>
        )}

        {aviso && (
          <p className={`text-sm ${aviso.tipo === 'ok' ? 'text-green-700' : 'text-red-600'}`}>{aviso.texto}</p>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <div className="bg-white rounded-xl shadow p-4 space-y-3">
          <div>
            <h4 className="text-sm font-semibold text-gray-700">Posibles duplicados ({duplicados.length})</h4>
            <p className="text-xs text-gray-400">Se parecen al escribirlos. Revisa antes de unir: no siempre son el mismo lugar.</p>
          </div>
          {duplicados.length === 0 && <p className="text-sm text-gray-400">No se encontraron.</p>}
          <ul className="divide-y divide-gray-100">
            {duplicados.map(g => (
              <li key={g.map(d => d.d).join('|')} className="py-2 flex items-start justify-between gap-2">
                <span className="text-sm text-gray-700">
                  {g.map((d, i) => <span key={d.d}>{i > 0 && <span className="text-gray-300"> · </span>}{d.d} <span className="text-gray-400 text-xs">({d.total})</span></span>)}
                </span>
                <button onClick={() => revisarGrupo(g)}
                  className="shrink-0 text-xs px-2 py-1 rounded border border-gray-300 text-gray-600 hover:bg-gray-50">Revisar</button>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-white rounded-xl shadow p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-gray-700">Todos los destinos ({destinos.length})</h4>
          </div>
          <input value={buscar} onChange={e => setBuscar(e.target.value)} placeholder="Buscar…" className={inputCls} />
          <ul className="max-h-[28rem] overflow-y-auto divide-y divide-gray-100 -mx-1">
            {filtrados.map(d => (
              <li key={d.d}>
                <label className="flex items-center gap-2 px-1 py-1.5 text-sm cursor-pointer hover:bg-gray-50 rounded">
                  <input type="checkbox" checked={elegidos.includes(d.d)} onChange={() => alternar(d.d)} className="accent-brand" />
                  <span className="flex-1 truncate text-gray-700">{d.d}</span>
                  <span className="text-xs text-gray-400 tabular-nums">{d.total}</span>
                </label>
              </li>
            ))}
            {!filtrados.length && <li className="text-sm text-gray-400 py-2">Sin resultados.</li>}
          </ul>
        </div>
      </div>
    </div>
  )
}
