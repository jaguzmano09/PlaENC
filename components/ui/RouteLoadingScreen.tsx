'use client'

import { usePathname } from 'next/navigation'
import { CoffeeLandscapeArt } from '@/components/brand/CoffeeOriginArt'

type LoadingKind = 'overview' | 'accounts' | 'budget' | 'transactions' | 'review' | 'form' | 'market' | 'article'
type Scene = 'finca' | 'harvest' | 'packing' | 'history' | 'record' | 'scan' | 'drying' | 'accounts' | 'market' | 'review' | 'rules' | 'mail' | 'settings' | 'admin' | 'exit' | 'path' | 'canopy' | 'edit'

type RouteCopy = { title: string; message: string; kind: LoadingKind; scene: Scene }

function routeCopy(pathname: string): RouteCopy {
  if (pathname === '/') return { title: 'Resumen', message: 'Estamos preparando el período y tus cuentas.', kind: 'overview', scene: 'harvest' }
  if (pathname === '/inicio') return { title: 'PlaENC', message: 'Estamos preparando una vista de la plataforma.', kind: 'article', scene: 'finca' }
  if (pathname === '/login' || pathname === '/actualizar-contrasena') return { title: 'Tu espacio financiero', message: 'Estamos preparando el acceso seguro.', kind: 'form', scene: 'path' }
  if (pathname === '/cuentas') return { title: 'Cuentas y bolsillos', message: 'Estamos organizando tus destinos de dinero.', kind: 'accounts', scene: 'packing' }
  if (pathname === '/presupuestos/categorias') return { title: 'Presupuesto por categoría', message: 'Estamos reuniendo asignaciones y movimientos del período.', kind: 'budget', scene: 'drying' }
  if (pathname === '/presupuestos/bolsillos') return { title: 'Presupuesto por bolsillo', message: 'Estamos preparando tus bolsillos y su contexto.', kind: 'budget', scene: 'accounts' }
  if (pathname === '/transacciones/nueva') return { title: 'Nueva transacción', message: 'Estamos preparando el formulario del movimiento.', kind: 'form', scene: 'record' }
  if (pathname === '/transacciones/ocr') return { title: 'Registrar por foto', message: 'Estamos preparando la captura y revisión de la imagen.', kind: 'form', scene: 'scan' }
  if (pathname === '/transacciones') return { title: 'Transacciones', message: 'Estamos preparando el historial de movimientos.', kind: 'transactions', scene: 'history' }
  if (pathname.startsWith('/transacciones/')) return { title: 'Editar transacción', message: 'Estamos preparando los datos del movimiento.', kind: 'form', scene: 'edit' }
  if (pathname === '/revision') return { title: 'Bandeja de revisión', message: 'Estamos reuniendo los movimientos que esperan tu decisión.', kind: 'review', scene: 'review' }
  if (pathname === '/revision/telegram') return { title: 'Conexión de Telegram', message: 'Estamos comprobando el estado del bot.', kind: 'accounts', scene: 'review' }
  if (pathname === '/mercado') return { title: 'Lista de mercado', message: 'Estamos preparando tus listas y precios guardados.', kind: 'market', scene: 'market' }
  if (pathname === '/reglas') return { title: 'Sugerencias', message: 'Estamos preparando tus destinos habituales.', kind: 'accounts', scene: 'rules' }
  if (pathname === '/correo') return { title: 'Correo', message: 'Estamos preparando la configuración de tus remitentes.', kind: 'accounts', scene: 'mail' }
  if (pathname === '/admin') return { title: 'Salud y adopción del producto', message: 'Estamos preparando indicadores agregados.', kind: 'overview', scene: 'admin' }
  if (pathname === '/eliminar-cuenta') return { title: 'Eliminar cuenta y datos', message: 'Estamos preparando la información para revisar esta acción.', kind: 'form', scene: 'exit' }
  if (pathname === '/cuenta-eliminada') return { title: 'Cuenta eliminada', message: 'Estamos preparando la confirmación.', kind: 'article', scene: 'exit' }
  if (pathname === '/configuracion' || pathname === '/consentimiento') return { title: 'Configuración', message: 'Estamos preparando las preferencias de tu espacio.', kind: 'form', scene: 'settings' }
  if (pathname === '/soporte') return { title: 'Soporte y privacidad', message: 'Estamos preparando el contenido de ayuda.', kind: 'article', scene: 'path' }
  if (pathname === '/terminos' || pathname === '/privacidad' || pathname === '/seguridad') return { title: 'Información de PlaENC', message: 'Estamos preparando el contenido solicitado.', kind: 'article', scene: 'canopy' }
  return { title: 'PlaENC', message: 'Estamos preparando esta sección.', kind: 'article', scene: 'canopy' }
}

export default function RouteLoadingScreen({ layoutHasScene = false }: { layoutHasScene?: boolean }) {
  const pathname = usePathname() ?? '/'
  const route = routeCopy(pathname)

  return (
    <section className="route-loading" aria-busy="true" aria-labelledby="route-loading-title">
      {!layoutHasScene && <div className="route-loading__scene" aria-hidden="true"><CoffeeLandscapeArt variant={route.scene} /></div>}
      <header className="route-loading__heading">
        <div>
          <h1 id="route-loading-title">{route.title}</h1>
          <p role="status" aria-live="polite" className="route-loading__message">
            <span className="route-loading__progress" aria-hidden="true"><i /></span>
            {route.message}
          </p>
        </div>
      </header>
      <div className={`route-loading__skeleton route-loading__skeleton--${route.kind}`} aria-hidden="true">
        {route.kind === 'overview' && <>
          <div className="route-loading__summary"><span /><span /><span /></div>
          <div className="route-loading__charts"><div className="route-loading__chart"><i /><i /><i /><i /><i /><i /><i /></div><div className="route-loading__chart route-loading__chart--donut"><span /></div></div>
          <div className="route-loading__rows"><span /><span /><span /></div>
        </>}
        {route.kind === 'accounts' && <div className="route-loading__rows route-loading__rows--accounts"><span /><span /><span /><span /></div>}
        {route.kind === 'budget' && <div className="route-loading__budget-list"><div /><div /><div /></div>}
        {route.kind === 'transactions' && <>
          <div className="route-loading__filters"><i /><i /><i /></div>
          <div className="route-loading__table"><span /><span /><span /><span /><span /></div>
        </>}
        {route.kind === 'review' && <div className="route-loading__review-list"><div /><div /></div>}
        {route.kind === 'form' && <div className="route-loading__form"><i /><i /><i /><i /></div>}
        {route.kind === 'market' && <div className="route-loading__market"><div /><div /><div /><div /><div /></div>}
        {route.kind === 'article' && <div className="route-loading__article"><i /><i /><i /><i /><i /><i /></div>}
      </div>
    </section>
  )
}
