import { supabase } from './supabase'

export const BUCKET = 'documentos-vehiculos'
export const MAX_BYTES = 10 * 1024 * 1024

// Documentos del vehículo. Los que tienen «campo» están ligados a la fecha de vencimiento
// del vehículo, que es la que usan los avisos de «Nuevo viaje» y «Control».
export const TIPOS = [
  { id: 'soap',      label: 'SOAP',                      campo: 'vencimiento_seguro' },
  { id: 'permiso',   label: 'Permiso de circulación',    campo: 'vencimiento_permiso_circulacion' },
  { id: 'revision',  label: 'Revisión técnica',          campo: 'vencimiento_revision_tecnica' },
  { id: 'gases',     label: 'Revisión de gases',         campo: 'vencimiento_revision_gases' },
  // Sin fecha en la ficha del vehículo: el vencimiento es opcional y no entra en los avisos.
  { id: 'tct',       label: 'TCT',                       campo: null },
  { id: 'poliza',    label: 'Póliza de seguro',          campo: null },
]
export const tipoPorId = id => TIPOS.find(t => t.id === id) || { id, label: id, campo: null }

export function estadoVencimiento(fecha) {
  if (!fecha) return null
  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  const dias = Math.floor((new Date(fecha + 'T00:00:00') - hoy) / 86400000)
  if (dias < 0) return { estado: 'vencido', dias }
  if (dias <= 30) return { estado: 'proximo', dias }
  return { estado: 'ok', dias }
}

export const fmtFecha = f => f ? new Date(f + 'T00:00:00').toLocaleDateString('es-CL') : ''

// Achica fotos a 2000 px y las pasa a JPEG; los PDF van tal cual.
export async function prepararArchivo(file) {
  if (file.type === 'application/pdf') return file
  if (!file.type.startsWith('image/')) throw new Error('Solo se aceptan PDF o fotos.')
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((ok, mal) => {
      const i = new Image()
      i.onload = () => ok(i)
      i.onerror = () => mal(new Error('No se pudo leer la foto. Prueba sacándola de nuevo o como PDF.'))
      i.src = url
    })
    const escala = Math.min(1, 2000 / Math.max(img.width, img.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.width * escala)
    canvas.height = Math.round(img.height * escala)
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise(ok => canvas.toBlob(ok, 'image/jpeg', 0.82))
    const nombre = file.name.replace(/\.[^.]+$/, '') + '.jpg'
    return new File([blob], nombre, { type: 'image/jpeg' })
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function subirArchivo(patente, tipo, file) {
  const ext = file.type === 'application/pdf' ? 'pdf' : 'jpg'
  const path = `${patente}/${tipo}-${Date.now()}.${ext}`
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type })
  if (error) throw new Error('No se pudo subir el archivo: ' + error.message)
  return path
}

export async function borrarArchivo(path) {
  if (path) await supabase.storage.from(BUCKET).remove([path])
}

// Enlaces temporales (1 hora) para ver los archivos.
export async function enlaces(paths) {
  const lista = paths.filter(Boolean)
  if (!lista.length) return {}
  const { data } = await supabase.storage.from(BUCKET).createSignedUrls(lista, 3600)
  return Object.fromEntries((data || []).filter(d => d.signedUrl).map(d => [d.path, d.signedUrl]))
}

// Deja en el vehículo la fecha de vencimiento del documento más nuevo de ese tipo.
export async function sincronizarVencimiento(patente, tipo) {
  const campo = tipoPorId(tipo).campo
  if (!campo) return
  const { data } = await supabase
    .from('vehiculo_documentos')
    .select('vencimiento')
    .eq('patente', patente).eq('tipo', tipo).not('vencimiento', 'is', null)
    .order('vencimiento', { ascending: false }).limit(1)
  const fecha = data?.[0]?.vencimiento
  if (fecha) await supabase.from('vehiculos').update({ [campo]: fecha }).eq('patente', patente)
}
