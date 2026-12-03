import { useState } from 'react'
import { generarRespaldo } from '../../lib/respaldo'

export default function Respaldo() {
  const [avance, setAvance] = useState('')
  const [trabajando, setTrabajando] = useState(false)
  const [resultado, setResultado] = useState(null)
  const [error, setError] = useState('')

  async function descargar() {
    setTrabajando(true)
    setError('')
    setResultado(null)
    try {
      const { blob, nombreArchivo, resumen } = await generarRespaldo(setAvance)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = nombreArchivo
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 60000)
      setResultado({ ...resumen, nombreArchivo, mb: (blob.size / 1024 / 1024).toFixed(1) })
    } catch (e) {
      setError(e.message || 'No se pudo generar el respaldo.')
    }
    setAvance('')
    setTrabajando(false)
  }

  return (
    <div className="bg-white rounded-xl shadow p-6 space-y-5 max-w-2xl">
      <div className="space-y-1">
        <h3 className="font-semibold text-gray-700">Respaldo completo</h3>
        <p className="text-sm text-gray-500">
          Descarga un archivo .zip con todo lo que hay en la aplicación:
        </p>
      </div>

      <ul className="text-sm text-gray-600 space-y-1.5 list-disc pl-5">
        <li><b>Planilla Excel</b> con los viajes, vehículos, choferes y documentos (una hoja cada uno).</li>
        <li><b>Carpeta «documentos»</b> con los PDF y fotos, ordenados por patente.</li>
        <li><b>Carpeta «datos»</b> con los mismos datos tal como están en la base, por si hay que restaurar.</li>
      </ul>

      <p className="text-xs text-gray-400">
        Guárdalo en un lugar seguro fuera de este equipo (pendrive, Drive). Conviene bajar uno al mes.
      </p>

      <button onClick={descargar} disabled={trabajando}
        className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-brand hover:bg-brand-dark text-white text-sm font-medium disabled:opacity-60">
        {trabajando ? 'Preparando…' : 'Descargar respaldo'}
      </button>

      {avance && <p className="text-sm text-gray-500">{avance}</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {resultado && (
        <div className={`rounded-lg border p-3 text-sm ${resultado.fallidos ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-green-300 bg-green-50 text-green-800'}`}>
          <p className="font-medium">Listo: «{resultado.nombreArchivo}» ({resultado.mb} MB)</p>
          <p className="mt-1">
            {resultado.viajes} viajes · {resultado.vehiculos} vehículos · {resultado.choferes} choferes · {resultado.documentos} documentos ({resultado.archivos} archivos)
          </p>
          {resultado.fallidos > 0 && <p className="mt-1">{resultado.fallidos} archivos no se pudieron bajar. Inténtalo de nuevo.</p>}
        </div>
      )}
    </div>
  )
}
