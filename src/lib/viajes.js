import { supabase } from './supabase'

// Sube el km actual del vehículo solo si el nuevo valor es MAYOR al que tiene.
// Así, cerrar un viaje antiguo nunca hace retroceder el odómetro.
// La condición va en la misma consulta para que sea atómica.
export async function subirKmVehiculo(patente, km) {
  const valor = Number(km)
  if (!patente || !Number.isFinite(valor)) return
  await supabase
    .from('vehiculos')
    .update({ km_actuales: valor })
    .eq('patente', patente)
    .or(`km_actuales.is.null,km_actuales.lt.${valor}`)
}

// true si ambas horas están y la llegada es anterior a la salida.
// Recibe los valores de inputs datetime-local ("AAAA-MM-DDTHH:MM", hora de Chile).
export function llegadaAntesDeSalida(horaSalida, horaLlegada) {
  if (!horaSalida || !horaLlegada) return false
  return new Date(horaLlegada) < new Date(horaSalida)
}

export const MSG_LLEGADA_ANTES = 'La hora de llegada no puede ser anterior a la hora de salida.'

// Si el viaje suma más de 1.000 km, pide confirmar (suele ser un dígito de más).
// Devuelve true si se puede guardar.
export const KM_VIAJE_SOSPECHOSO = 1000
export function confirmarKmViaje(kmSalida, kmLlegada) {
  if (kmSalida === '' || kmSalida == null || kmLlegada === '' || kmLlegada == null) return true
  const recorrido = Number(kmLlegada) - Number(kmSalida)
  if (!(recorrido > KM_VIAJE_SOSPECHOSO)) return true
  const fmt = n => Number(n).toLocaleString('es-CL')
  return confirm(
    `Este viaje suma ${fmt(recorrido)} km (de ${fmt(kmSalida)} a ${fmt(kmLlegada)}).\n\n` +
    'Revisa que no sobre o falte un dígito. ¿Guardar igual?'
  )
}
