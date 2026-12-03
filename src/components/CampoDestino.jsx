import { useEffect, useMemo, useRef, useState } from 'react'
import { traerTodo } from '../lib/respaldo'

// Sin tildes, minúsculas y un solo espacio: «Gran  Avenída» = «gran avenida».
const normal = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/\s+/g, ' ')
const limpio = s => (s || '').trim().replace(/\s+/g, ' ')

// Destinos ya usados, agrupados por su forma normalizada. Se cargan una vez por sesión.
let cache = null
async function cargarDestinos() {
  if (!cache) {
    cache = traerTodo('viajes', 'destino').then(filas => {
      const grupos = new Map()
      for (const { destino } of filas) {
        const d = limpio(destino)
        if (!d) continue
        const k = normal(d)
        const g = grupos.get(k) || { k, total: 0, formas: new Map() }
        g.total++
        g.formas.set(d, (g.formas.get(d) || 0) + 1)
        grupos.set(k, g)
      }
      // Se muestra la forma más escrita de cada destino.
      return [...grupos.values()]
        .map(g => ({ k: g.k, label: [...g.formas.entries()].sort((a, b) => b[1] - a[1])[0][0], total: g.total }))
        .sort((a, b) => b.total - a.total)
    }).catch(() => { cache = null; return [] })
  }
  return cache
}
export function olvidarDestinos() { cache = null }

const MAX = 6

export default function CampoDestino({ value, onChange, className, placeholder, name = 'destino' }) {
  const [destinos, setDestinos] = useState([])
  const [abierto, setAbierto] = useState(false)
  const [marcado, setMarcado] = useState(-1)
  const lista = useRef(null)

  useEffect(() => { cargarDestinos().then(setDestinos) }, [])

  const sugerencias = useMemo(() => {
    const q = normal(value)
    if (!q) return destinos.slice(0, MAX)
    if (destinos.some(d => d.k === q && d.label === limpio(value))) return []
    const empiezan = [], contienen = []
    for (const d of destinos) {
      if (d.k.startsWith(q) || d.k.split(' ').some(p => p.startsWith(q))) empiezan.push(d)
      else if (d.k.includes(q)) contienen.push(d)
    }
    return [...empiezan, ...contienen].slice(0, MAX)
  }, [value, destinos])

  const visible = abierto && sugerencias.length > 0

  function elegir(d) {
    onChange(d.label)
    setAbierto(false)
    setMarcado(-1)
  }

  function teclas(e) {
    if (!visible) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setMarcado(i => Math.min(i + 1, sugerencias.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setMarcado(i => Math.max(i - 1, -1)) }
    else if (e.key === 'Enter' && marcado >= 0) { e.preventDefault(); elegir(sugerencias[marcado]) }
    else if (e.key === 'Escape') setAbierto(false)
  }

  return (
    <div className="relative">
      <input
        type="text"
        name={name}
        value={value}
        autoComplete="off"
        placeholder={placeholder}
        className={className}
        onChange={e => { onChange(e.target.value); setAbierto(true); setMarcado(-1) }}
        onFocus={() => setAbierto(true)}
        onBlur={() => { setAbierto(false); if (value !== limpio(value)) onChange(limpio(value)) }}
        onKeyDown={teclas}
        role="combobox"
        aria-expanded={visible}
        aria-autocomplete="list"
      />
      {visible && (
        <ul ref={lista} role="listbox"
          className="absolute z-30 left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg overflow-hidden">
          {!normal(value) && <li className="px-3 pt-2 pb-1 text-[11px] text-gray-400">Destinos más usados</li>}
          {sugerencias.map((d, i) => (
            <li key={d.k} role="option" aria-selected={i === marcado}
              onMouseDown={e => { e.preventDefault(); elegir(d) }}
              onMouseEnter={() => setMarcado(i)}
              className={`flex items-center justify-between gap-2 px-3 py-2 text-sm cursor-pointer ${i === marcado ? 'bg-brand-50 text-brand' : 'text-gray-700'}`}>
              <span className="truncate">{d.label}</span>
              <span className="text-[11px] text-gray-400 shrink-0">{d.total} {d.total === 1 ? 'viaje' : 'viajes'}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
