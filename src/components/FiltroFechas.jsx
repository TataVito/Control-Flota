// Filtro «Desde / Hasta» para listas de viajes.
// Sin fechas, la lista muestra los últimos LIMITE_SIN_FECHAS viajes (salvo que se pidan todos).
export const LIMITE_SIN_FECHAS = 200

// Aplica el rango a una consulta de Supabase sobre hora_salida.
// Las fechas vienen de <input type="date"> (AAAA-MM-DD) y se toman en hora de Chile:
// «hasta» incluye el día completo.
export function aplicarRangoFechas(consulta, desde, hasta, limitar = true) {
  let q = consulta
  if (desde) q = q.gte('hora_salida', new Date(desde + 'T00:00:00').toISOString())
  if (hasta) {
    const fin = new Date(hasta + 'T00:00:00')
    fin.setDate(fin.getDate() + 1)
    q = q.lt('hora_salida', fin.toISOString())
  }
  if (limitar && !desde && !hasta) q = q.limit(LIMITE_SIN_FECHAS)
  return q
}

export default function FiltroFechas({ desde, hasta, onCambiar, cantidad, todos = false }) {
  const inputCls = 'border border-gray-300 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40'
  const hayFiltro = desde || hasta
  const rangoInvalido = desde && hasta && hasta < desde

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-2 text-sm">
      <div className="flex items-center gap-2">
        <label className="text-gray-500 w-12 sm:w-auto">Desde</label>
        <input type="date" value={desde} max={hasta || undefined}
          onChange={e => onCambiar(e.target.value, hasta)} className={inputCls} />
      </div>
      <div className="flex items-center gap-2">
        <label className="text-gray-500 w-12 sm:w-auto">Hasta</label>
        <input type="date" value={hasta} min={desde || undefined}
          onChange={e => onCambiar(desde, e.target.value)} className={inputCls} />
      </div>
      {hayFiltro && (
        <button onClick={() => onCambiar('', '')}
          className="text-xs px-2 py-1.5 rounded border border-gray-300 text-gray-500 hover:bg-gray-100 self-start sm:self-auto">
          Quitar fechas
        </button>
      )}
      <span className="text-xs text-gray-400 sm:ml-auto">
        {rangoInvalido
          ? <span className="text-red-500">«Hasta» es anterior a «Desde».</span>
          : hayFiltro
            ? `${cantidad} viajes en el rango`
            : todos
              ? `${cantidad} viajes en total`
              : `Mostrando los últimos ${LIMITE_SIN_FECHAS} viajes. Elige fechas para ver anteriores.`}
      </span>
    </div>
  )
}
