// Read-only inspection of a Colombian collective investment fund in the SFC
// open-data dataset. It prints the newest cuts for one business code and
// participation type so a fund/class can be confirmed before linking.
//
// Public data only. No authentication, no writes, no member data.
// Usage: node scripts/inspect-sfc-fund.mjs <codigo_negocio> <tipo_participacion>
// Example: node scripts/inspect-sfc-fund.mjs 123532 1

import { createHash } from 'node:crypto'

const [code, participation] = process.argv.slice(2)
if (!/^\d{1,12}$/.test(code ?? '') || !/^\d{1,12}$/.test(participation ?? '')) {
  console.error('Uso: node scripts/inspect-sfc-fund.mjs <codigo_negocio> <tipo_participacion>')
  process.exit(2)
}

const url = new URL('https://www.datos.gov.co/resource/qhpu-8ixx.json')
url.search = new URLSearchParams({
  codigo_negocio: code,
  tipo_participacion: participation,
  '$select': 'nombre_patrimonio,nombre_entidad,fecha_corte,valor_unidad_operaciones,principal_compartimento',
  '$order': 'fecha_corte DESC',
  '$limit': '6',
}).toString()

const response = await fetch(url)
if (!response.ok) {
  console.error(`La consulta falló con estado ${response.status}`)
  process.exit(1)
}

const rows = await response.json()
if (!Array.isArray(rows) || rows.length === 0) {
  console.log('Sin registros para esos códigos. Revisa el código de negocio y el tipo de participación.')
  process.exit(0)
}

console.log(`Código ${code} · participación ${participation}`)
for (const row of rows) {
  console.log([
    String(row.fecha_corte ?? '').slice(0, 10),
    row.nombre_patrimonio,
    row.nombre_entidad,
    `compartimento ${row.principal_compartimento ?? 'sin dato'}`,
    `valor ${row.valor_unidad_operaciones}`,
  ].join(' | '))
}

const newest = String(rows[0].fecha_corte ?? '').slice(0, 10)
const sameDay = rows.filter((row) => String(row.fecha_corte ?? '').slice(0, 10) === newest)
const identities = new Set(sameDay.map((row) => `${row.nombre_patrimonio}|${row.nombre_entidad}|${row.principal_compartimento}`))
if (identities.size > 1) {
  console.log(`\nAviso: el corte ${newest} tiene ${identities.size} identidades distintas. La vinculación exige una clase inequívoca.`)
} else {
  console.log(`\nEl corte ${newest} tiene una identidad única. Confirma la moneda y las participaciones con tu extracto.`)
  const row = rows[0]
  const identity = createHash('sha256').update(JSON.stringify([row.nombre_patrimonio, row.nombre_entidad, row.principal_compartimento])).digest('hex')
  console.log(`Identificador de fuente: sfc:${code}:${participation}:${identity}`)
}
