'use client'

import { usePathname } from 'next/navigation'
import { CoffeeLandscapeArt } from './CoffeeOriginArt'

const sceneByRoute = {
  '/': 'harvest',
  '/inicio': 'finca',
  '/cuentas': 'packing',
  '/inversiones': 'portfolio',
  '/transacciones': 'history',
  '/transacciones/nueva': 'record',
  '/transacciones/ocr': 'scan',
  '/presupuestos/categorias': 'drying',
  '/presupuestos/bolsillos': 'accounts',
  '/mercado': 'market',
  '/revision': 'review',
  '/reglas': 'rules',
  '/correo': 'mail',
  '/configuracion': 'settings',
  '/admin': 'admin',
  '/eliminar-cuenta': 'exit',
  '/cuenta-eliminada': 'exit',
  '/terminos': 'canopy',
  '/privacidad': 'canopy',
  '/seguridad': 'canopy',
  '/soporte': 'path',
  '/consentimiento': 'settings',
  '/login': 'path',
  '/actualizar-contrasena': 'cultivation',
} as const

export function CoffeePageBackdrop() {
  const pathname = usePathname()
  const scene = sceneByRoute[pathname as keyof typeof sceneByRoute]
    ?? (pathname.startsWith('/transacciones/') ? 'edit' : 'canopy')
  return <div className="coffee-page-backdrop" data-coffee-scene={scene} aria-hidden="true"><CoffeeLandscapeArt variant={scene} /></div>
}
