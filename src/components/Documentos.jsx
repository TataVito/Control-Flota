import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import {
  TIPOS, tipoPorId, estadoVencimiento, fmtFecha, MAX_BYTES,
  prepararArchivo, subirArchivo, borrarArchivo, enlaces, sincronizarVencimiento,
} from '../lib/documentos'

const COLOR = {
  vencido: 'bg-red-100 text-red-700 border-red-300',
  proximo: 'bg-amber-100 text-amber-700 border-amber-300',
  ok:      'bg-green-50 text-green-700 border-green-300',
  nada:    'bg-gray-50 text-gray-400 border-gray-200',
}
const PUNTO = { vencido: 'bg-red-500', proximo: 'bg-amber-400', ok: 'bg-green-500', nada: 'bg-gray-300' }

function textoEstado(v) {
  if (!v) return 'Sin fecha'
  if (v.estado === 'vencido') return `Vencido hace ${-v.dias} ${-v.dias === 1 ? 'día' : 'días'}`
  if (v.dias === 0) return 'Vence hoy'
  if (v.estado === 'proximo') return `Vence en ${v.dias} ${v.dias === 1 ? 'día' : 'días'}`
  return 'Vigente'
}

// Peor estado entre los vencimientos del vehículo (para el punto de color).
function estadoVehiculo(vehiculo) {
  const est = TIPOS.filter(t => t.campo).map(t => estadoVencimiento(vehiculo[t.campo])?.estado)
  if (est.includes('vencido')) return 'vencido'
  if (est.includes('proximo')) return 'proximo'
  if (est.some(Boolean)) return 'ok'
  return 'nada'
}

function Archivo({ doc, url }) {
  if (!doc?.archivo_path) return <span className="text-xs text-gray-400">Sin archivo</span>
  if (!url) return <span className="text-xs text-gray-400">Cargando archivo…</span>
  const esFoto = doc.archivo_tipo?.startsWith('image/')
  return (
    <a href={url} target="_blank" rel="noreferrer"
      className="inline-flex items-center gap-2 text-sm text-brand hover:underline">
      {esFoto
        ? <img src={url} alt="" className="h-12 w-12 object-cover rounded border border-gray-200" />
        : <span className="h-12 w-12 flex items-center justify-center rounded border border-gray-200 bg-white text-xs font-bold text-gray-500">PDF</span>}
      Ver {esFoto ? 'foto' : 'PDF'}
    </a>
  )
}

function Tarjeta({ titulo, doc, vencimiento, anteriores, urls, esAdmin, onEditar, onBorrar, onAgregar }) {
  const [verAnteriores, setVerAnteriores] = useState(false)
  const v = estadoVencimiento(vencimiento)
  const color = COLOR[v?.estado || 'nada']

  return (
    <div className={`border rounded-xl p-4 space-y-3 ${color}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-gray-800">{titulo}</p>
          {doc?.notas && doc.tipo !== 'otro' && <p className="text-xs text-gray-500 mt-0.5">{doc.notas}</p>}
        </div>
        {vencimiento !== undefined && (
          <div className="text-right shrink-0">
            {vencimiento && <p className="text-sm font-bold">{fmtFecha(vencimiento)}</p>}
            <p className="text-xs font-semibold uppercase tracking-wide">{textoEstado(v)}</p>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 flex-wrap">
        <Archivo doc={doc} url={urls[doc?.archivo_path]} />
        {esAdmin && (
          <div className="flex gap-1.5">
            {doc ? (
              <>
                {doc.tipo !== 'otro' && (
                  <button onClick={() => onAgregar()} className="text-xs px-2 py-1 rounded border border-gray-300 bg-white text-gray-600 hover:bg-gray-50">Renovar</button>
                )}
                <button onClick={() => onEditar(doc)} className="text-xs px-2 py-1 rounded border border-gray-300 bg-white text-gray-600 hover:bg-gray-50">Editar</button>
                <button onClick={() => onBorrar(doc)} className="text-xs px-2 py-1 rounded border border-red-200 bg-white text-red-600 hover:bg-red-50">Borrar</button>
              </>
            ) : (
              <button onClick={() => onAgregar()} className="text-xs px-2 py-1 rounded border border-gray-300 bg-white text-gray-600 hover:bg-gray-50">Subir documento</button>
            )}
          </div>
        )}
      </div>

      {anteriores?.length > 0 && (
        <div className="border-t border-black/5 pt-2">
          <button onClick={() => setVerAnteriores(x => !x)} className="text-xs text-gray-500 hover:text-gray-700">
            {verAnteriores ? '▾' : '▸'} Anteriores ({anteriores.length})
          </button>
          {verAnteriores && (
            <ul className="mt-2 space-y-1.5">
              {anteriores.map(d => (
                <li key={d.id} className="flex items-center justify-between gap-2 text-xs text-gray-600">
                  <span>
                    {d.vencimiento ? `Vencía ${fmtFecha(d.vencimiento)}` : `Subido ${new Date(d.created_at).toLocaleDateString('es-CL')}`}
                  </span>
                  <span className="flex gap-2">
                    {d.archivo_path && urls[d.archivo_path] && (
                      <a href={urls[d.archivo_path]} target="_blank" rel="noreferrer" className="text-brand hover:underline">Ver</a>
                    )}
                    {esAdmin && <button onClick={() => onBorrar(d)} className="text-red-600 hover:underline">Borrar</button>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

function Formulario({ patente, inicial, onCerrar, onGuardado }) {
  const editando = !!inicial?.id
  const [form, setForm] = useState({
    tipo: inicial?.tipo || 'soap',
    vencimiento: inicial?.vencimiento || '',
    notas: inicial?.notas || '',
  })
  const [archivo, setArchivo] = useState(null)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const tipo = tipoPorId(form.tipo)

  async function guardar(e) {
    e.preventDefault()
    setError('')
    if (tipo.campo && !form.vencimiento) return setError('Indica la fecha de vencimiento.')
    if (form.tipo === 'otro' && !form.notas.trim()) return setError('Escribe qué documento es (ej.: «Certificado de gases del fabricante»).')
    if (!editando && !archivo && !confirm('No elegiste archivo. ¿Guardar solo la fecha?')) return

    setGuardando(true)
    let nuevoPath = null
    try {
      let datosArchivo = {}
      if (archivo) {
        const listo = await prepararArchivo(archivo)
        if (listo.size > MAX_BYTES) throw new Error('El archivo pesa más de 10 MB. Prueba con una foto o un PDF más liviano.')
        nuevoPath = await subirArchivo(patente, form.tipo, listo)
        datosArchivo = { archivo_path: nuevoPath, archivo_nombre: archivo.name, archivo_tipo: listo.type }
      }
      const datos = {
        tipo: form.tipo,
        vencimiento: form.vencimiento || null,
        notas: form.notas.trim() || null,
        ...datosArchivo,
      }
      const { error: err } = editando
        ? await supabase.from('vehiculo_documentos').update(datos).eq('id', inicial.id)
        : await supabase.from('vehiculo_documentos').insert([{ patente, ...datos }])
      if (err) throw new Error('No se pudo guardar: ' + err.message)

      if (editando && nuevoPath && inicial.archivo_path) await borrarArchivo(inicial.archivo_path)
      await sincronizarVencimiento(patente, form.tipo)
      if (editando && inicial.tipo !== form.tipo) await sincronizarVencimiento(patente, inicial.tipo)
      onGuardado()
    } catch (err) {
      if (nuevoPath) await borrarArchivo(nuevoPath)
      setError(err.message)
      setGuardando(false)
    }
  }

  const inputCls = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40'

  return (
    <div className="fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center z-50 p-0 sm:p-4" onClick={onCerrar}>
      <form onSubmit={guardar} onClick={e => e.stopPropagation()}
        className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-xl shadow-xl p-5 space-y-4 max-h-[90vh] overflow-y-auto">
        <h3 className="text-base font-semibold text-gray-800">
          {editando ? 'Editar documento' : 'Agregar documento'} · {patente}
        </h3>

        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">Documento</label>
          <select value={form.tipo} onChange={e => setForm(f => ({ ...f, tipo: e.target.value }))} className={inputCls}>
            {TIPOS.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">
            Vence el {tipo.campo ? '' : <span className="text-gray-400">(opcional)</span>}
          </label>
          <input type="date" value={form.vencimiento} onChange={e => setForm(f => ({ ...f, vencimiento: e.target.value }))} className={inputCls} />
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">
            Archivo (PDF o foto) {editando && <span className="text-gray-400">— déjalo vacío para mantener el actual</span>}
          </label>
          <input type="file" accept="application/pdf,image/*" onChange={e => setArchivo(e.target.files[0] || null)}
            className="w-full text-sm file:mr-3 file:px-3 file:py-1.5 file:rounded file:border-0 file:bg-brand-50 file:text-brand file:font-medium" />
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">
            Notas {form.tipo === 'otro' ? '(qué documento es)' : <span className="text-gray-400">(opcional)</span>}
          </label>
          <input value={form.notas} onChange={e => setForm(f => ({ ...f, notas: e.target.value }))} className={inputCls}
            placeholder={form.tipo === 'otro' ? 'Ej.: Certificado de homologación' : 'Ej.: Compañía, n° de póliza'} />
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex gap-2 justify-end">
          <button type="button" onClick={onCerrar} className="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50">Cancelar</button>
          <button type="submit" disabled={guardando} className="px-4 py-2 text-sm rounded-lg bg-brand hover:bg-brand-dark text-white font-medium disabled:opacity-60">
            {guardando ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </form>
    </div>
  )
}

export default function Documentos({ esAdmin }) {
  const [vehiculos, setVehiculos] = useState([])
  const [patente, setPatente] = useState('')
  const [docs, setDocs] = useState([])
  const [urls, setUrls] = useState({})
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [formulario, setFormulario] = useState(null)

  async function cargarVehiculos() {
    const { data, error: err } = await supabase.from('vehiculos').select('*').order('patente')
    if (err) setError('No se pudieron cargar los vehículos: ' + err.message)
    setVehiculos(data || [])
    setCargando(false)
  }

  async function cargarDocs(p) {
    if (!p) { setDocs([]); setUrls({}); return }
    const { data, error: err } = await supabase
      .from('vehiculo_documentos').select('*').eq('patente', p).order('created_at', { ascending: false })
    if (err) { setError('No se pudieron cargar los documentos: ' + err.message); return }
    setError('')
    setDocs(data || [])
    setUrls(await enlaces((data || []).map(d => d.archivo_path)))
  }

  useEffect(() => { cargarVehiculos() }, [])
  useEffect(() => { cargarDocs(patente) }, [patente])

  const vehiculo = vehiculos.find(v => v.patente === patente)

  const tarjetas = useMemo(() => {
    if (!vehiculo) return []
    const lista = []
    for (const t of TIPOS) {
      const deTipo = docs.filter(d => d.tipo === t.id)
      if (t.id === 'otro') {
        deTipo.forEach(d => lista.push({ key: d.id, tipo: t.id, titulo: d.notas || 'Otro documento', doc: d, vencimiento: d.vencimiento || undefined, anteriores: [] }))
        continue
      }
      // El vigente es el de vencimiento más lejano; si no tienen fecha, el más nuevo.
      const orden = [...deTipo].sort((a, b) =>
        (b.vencimiento || '').localeCompare(a.vencimiento || '') || b.created_at.localeCompare(a.created_at))
      const [actual, ...anteriores] = orden
      const vencimiento = t.campo ? (actual?.vencimiento || vehiculo[t.campo] || null) : (actual?.vencimiento || undefined)
      lista.push({ key: t.id, tipo: t.id, titulo: t.label, doc: actual, vencimiento, anteriores })
    }
    return lista
  }, [docs, vehiculo])

  async function borrar(doc) {
    if (!confirm(`¿Borrar «${tipoPorId(doc.tipo).label}${doc.vencimiento ? ' que vence el ' + fmtFecha(doc.vencimiento) : ''}» de ${patente}? No se puede deshacer.`)) return
    const { error: err } = await supabase.from('vehiculo_documentos').delete().eq('id', doc.id)
    if (err) { alert('No se pudo borrar: ' + err.message); return }
    await borrarArchivo(doc.archivo_path)
    await sincronizarVencimiento(patente, doc.tipo)
    await Promise.all([cargarDocs(patente), cargarVehiculos()])
  }

  async function guardado() {
    setFormulario(null)
    await Promise.all([cargarDocs(patente), cargarVehiculos()])
  }

  if (cargando) return <p className="text-center text-gray-400 py-12">Cargando…</p>

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-gray-700">Documentos de vehículos</h2>
        {!esAdmin && <p className="text-xs text-gray-400 text-right">Para subir o cambiar documentos, entra a Administración.</p>}
      </div>

      <div className="bg-white rounded-xl shadow p-4 space-y-2">
        <p className="text-xs font-medium text-gray-500">Elige una patente</p>
        <div className="flex flex-wrap gap-2">
          {vehiculos.map(v => {
            const est = estadoVehiculo(v)
            return (
              <button key={v.patente} onClick={() => setPatente(v.patente)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm font-medium transition-colors ${
                  patente === v.patente ? 'bg-brand text-white border-brand' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}>
                <span className={`h-2.5 w-2.5 rounded-full ${PUNTO[est]}`} />
                {v.patente}
              </button>
            )
          })}
        </div>
        <p className="text-xs text-gray-400 flex flex-wrap gap-x-3">
          <span><span className="inline-block h-2 w-2 rounded-full bg-red-500 mr-1" />algo vencido</span>
          <span><span className="inline-block h-2 w-2 rounded-full bg-amber-400 mr-1" />vence en 30 días</span>
          <span><span className="inline-block h-2 w-2 rounded-full bg-green-500 mr-1" />al día</span>
        </p>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {vehiculo && (
        <div className="space-y-4">
          <div className="flex items-end justify-between gap-2 flex-wrap">
            <div>
              <p className="text-xl font-bold text-gray-800">{vehiculo.patente}</p>
              <p className="text-sm text-gray-500">{[vehiculo.tipo, vehiculo.marca, vehiculo.modelo, vehiculo.anio].filter(Boolean).join(' · ')}</p>
            </div>
            {esAdmin && (
              <button onClick={() => setFormulario({ tipo: 'otro' })}
                className="px-4 py-2 text-sm rounded-lg bg-brand hover:bg-brand-dark text-white font-medium">
                + Otro documento
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {tarjetas.map(c => (
              <Tarjeta key={c.key} titulo={c.titulo} doc={c.doc} vencimiento={c.vencimiento}
                anteriores={c.anteriores} urls={urls} esAdmin={esAdmin}
                onAgregar={() => setFormulario({ tipo: c.tipo })}
                onEditar={d => setFormulario(d)}
                onBorrar={borrar} />
            ))}
          </div>
        </div>
      )}

      {formulario && (
        <Formulario patente={patente} inicial={formulario} onCerrar={() => setFormulario(null)} onGuardado={guardado} />
      )}
    </div>
  )
}
