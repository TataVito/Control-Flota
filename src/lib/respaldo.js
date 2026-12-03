import JSZip from 'jszip'
import { utils, write } from 'xlsx'
import { supabase } from './supabase'
import { BUCKET, tipoPorId } from './documentos'

// Trae una tabla completa, de a 1000 filas (límite de Supabase por consulta).
export async function traerTodo(tabla, select = '*', orden = null) {
  const filas = []
  for (let desde = 0; ; desde += 1000) {
    let q = supabase.from(tabla).select(select).range(desde, desde + 999)
    if (orden) q = q.order(orden, { ascending: true })
    const { data, error } = await q
    if (error) throw new Error(`No se pudo leer ${tabla}: ${error.message}`)
    filas.push(...data)
    if (data.length < 1000) return filas
  }
}

const fecha = iso => iso ? new Date(iso).toLocaleDateString('es-CL') : ''
const hora = iso => iso ? new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false }) : ''
const hoyISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Arma el .zip con planilla, datos en bruto y archivos de documentos.
// onAvance(texto) informa el progreso.
export async function generarRespaldo(onAvance = () => {}) {
  onAvance('Leyendo viajes, vehículos y choferes…')
  const [viajes, vehiculos, choferes, documentos] = await Promise.all([
    traerTodo('viajes', '*', 'hora_salida'),
    traerTodo('vehiculos', '*', 'patente'),
    traerTodo('choferes', '*', 'nombre'),
    traerTodo('vehiculo_documentos', '*', 'created_at'),
  ])
  const nombre = Object.fromEntries(choferes.map(c => [c.id, c.nombre]))
  const zip = new JSZip()
  const hoy = hoyISO()

  // Archivos de documentos
  const rutaEnZip = {}
  const conArchivo = documentos.filter(d => d.archivo_path)
  let fallidos = 0
  for (let i = 0; i < conArchivo.length; i++) {
    const d = conArchivo[i]
    onAvance(`Descargando documentos ${i + 1} de ${conArchivo.length}…`)
    const { data, error } = await supabase.storage.from(BUCKET).download(d.archivo_path)
    if (error || !data) { fallidos++; continue }
    const ext = d.archivo_tipo === 'application/pdf' ? 'pdf' : 'jpg'
    let ruta = `documentos/${d.patente}/${tipoPorId(d.tipo).label}${d.vencimiento ? ' vence ' + d.vencimiento : ''}.${ext}`
    if (Object.values(rutaEnZip).includes(ruta)) ruta = ruta.replace(`.${ext}`, ` (${d.id.slice(0, 4)}).${ext}`)
    rutaEnZip[d.id] = ruta
    zip.file(ruta, data)
  }

  onAvance('Armando la planilla…')
  const wb = utils.book_new()
  const hoja = (filas, nombreHoja) => utils.book_append_sheet(wb, utils.json_to_sheet(filas), nombreHoja)

  hoja(viajes.map(v => ({
    'Fecha salida': fecha(v.hora_salida),
    'Hora salida': hora(v.hora_salida),
    Patente: v.patente,
    Chofer: nombre[v.chofer_id] || '',
    'Chofer 2': nombre[v.chofer2_id] || '',
    Destino: v.destino || '',
    Motivo: v.motivo || '',
    'N° guía': v.numero_guia || '',
    'Km salida': v.km_salida,
    'Km llegada': v.km_llegada,
    'Km recorridos': v.km_llegada != null && v.km_salida != null ? v.km_llegada - v.km_salida : null,
    'Fecha llegada': fecha(v.hora_llegada),
    'Hora llegada': hora(v.hora_llegada),
    Observaciones: v.observaciones || '',
  })), 'Viajes')
  hoja(vehiculos, 'Vehículos')
  hoja(choferes.map(c => ({ Nombre: c.nombre, RUT: c.rut || '', Activo: c.activo ? 'Sí' : 'No' })), 'Choferes')
  hoja(documentos.map(d => ({
    Patente: d.patente,
    Documento: tipoPorId(d.tipo).label,
    Vence: d.vencimiento ? fecha(d.vencimiento + 'T12:00:00') : '',
    Archivo: rutaEnZip[d.id] || (d.archivo_path ? 'NO SE PUDO DESCARGAR' : 'Sin archivo'),
    Notas: d.notas || '',
    Subido: fecha(d.created_at),
  })), 'Documentos')

  zip.file(`Control de Flota ${hoy}.xlsx`, write(wb, { type: 'array', bookType: 'xlsx' }))

  // Datos en bruto, tal como están en la base (sirven para restaurar).
  const datos = zip.folder('datos')
  datos.file('viajes.json', JSON.stringify(viajes, null, 1))
  datos.file('vehiculos.json', JSON.stringify(vehiculos, null, 1))
  datos.file('choferes.json', JSON.stringify(choferes, null, 1))
  datos.file('vehiculo_documentos.json', JSON.stringify(documentos, null, 1))

  zip.file('LEEME.txt', [
    `Respaldo Control de Flota — ${new Date().toLocaleString('es-CL')}`,
    '',
    `· Control de Flota ${hoy}.xlsx: planilla con ${viajes.length} viajes, ${vehiculos.length} vehículos, ${choferes.length} choferes y ${documentos.length} documentos.`,
    `· documentos/: ${conArchivo.length - fallidos} archivos (PDF y fotos), una carpeta por patente.`,
    '· datos/: los mismos datos en formato JSON, tal como están en la base. Sirven para restaurar.',
    fallidos ? `\nATENCIÓN: ${fallidos} archivos no se pudieron descargar. Revisa la hoja «Documentos».` : '',
  ].join('\r\n'))

  onAvance('Comprimiendo…')
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } })
  return {
    blob,
    nombreArchivo: `Respaldo Control de Flota ${hoy}.zip`,
    resumen: { viajes: viajes.length, vehiculos: vehiculos.length, choferes: choferes.length, documentos: documentos.length, archivos: conArchivo.length - fallidos, fallidos },
  }
}
