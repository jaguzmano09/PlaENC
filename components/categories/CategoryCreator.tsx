'use client'

import { useId, useState } from 'react'
import { useFormStatus } from 'react-dom'
import { createCategory, updateCategoryDescription } from '@/lib/actions/rules'

const examples = [
  { name: 'Mercado', description: 'Alimentos, productos de aseo y otras compras para el hogar.', example: 'Frutas, arroz, jabón y compras del supermercado.' },
  { name: 'Servicios', description: 'Pagos de los servicios básicos y la conectividad del hogar.', example: 'Agua, energía, gas e internet.' },
  { name: 'Transporte', description: 'Desplazamientos cotidianos y gastos asociados al transporte.', example: 'Bus, transporte por aplicación, combustible y parqueadero.' },
  { name: 'Suscripciones', description: 'Pagos recurrentes por plataformas, aplicaciones o membresías.', example: 'Música, series, almacenamiento y herramientas digitales.' },
  { name: 'Salud', description: 'Consultas, medicamentos y otros gastos de cuidado de la salud.', example: 'Una cita médica, medicamentos o exámenes.' },
]

function SaveButton({ editing = false }: { editing?: boolean }) {
  const { pending } = useFormStatus()
  return <button type="submit" disabled={pending} aria-busy={pending} className="btn btn-primary min-h-11 w-full sm:w-auto">{pending ? 'Guardando…' : editing ? 'Guardar explicación' : 'Crear categoría'}</button>
}

export function CategoryCreator({ existingNames = [], redirectTo = '/presupuestos/categorias' }: { existingNames?: string[]; redirectTo?: string }) {
  const id = useId()
  const [choice, setChoice] = useState('custom')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const existing = new Set(existingNames.map((value) => value.trim().toLocaleLowerCase('es-CO')))
  const selectedExample = examples.find((example) => example.name === choice)

  function choose(value: string) {
    setChoice(value)
    const example = examples.find((item) => item.name === value)
    setName(example?.name ?? '')
    setDescription(example?.description ?? '')
  }

  return <form action={createCategory} className="mt-5 space-y-5">
    <input type="hidden" name="redirect_to" value={redirectTo} />
    <p className="max-w-2xl text-sm leading-6 text-ledger-muted">Una categoría expresa para qué usarás el dinero. La cuenta o el bolsillo indica dónde está. Puedes partir de un ejemplo y adaptar su nombre y explicación.</p>
    <fieldset>
      <legend className="text-sm font-semibold text-ledger-text">¿Qué quieres organizar?</legend>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {examples.map((example) => {
          const exists = existing.has(example.name.toLocaleLowerCase('es-CO'))
          return <label key={example.name} className={`category-purpose-option ${exists ? 'is-unavailable' : ''}`}>
            <input type="radio" name="category_example" value={example.name} checked={choice === example.name} disabled={exists} onChange={() => choose(example.name)} className="mt-1 accent-ledger-green" />
            <span><strong>{example.name}{exists && ' · Ya existe'}</strong><span>{example.description}</span></span>
          </label>
        })}
        <label className="category-purpose-option"><input type="radio" name="category_example" value="custom" checked={choice === 'custom'} onChange={() => choose('custom')} className="mt-1 accent-ledger-green" /><span><strong>Personalizada</strong><span>Define un propósito propio, como un viaje, estudio o un proyecto personal.</span></span></label>
      </div>
    </fieldset>
    {selectedExample && <p className="text-sm leading-6 text-ledger-muted"><strong className="text-ledger-text">Por ejemplo:</strong> {selectedExample.example}</p>}
    <div className="grid gap-5 lg:grid-cols-2">
      <label className="block text-sm font-medium text-ledger-text" htmlFor={`${id}-name`}>Nombre de la categoría
        <input id={`${id}-name`} name="name" value={name} onChange={(event) => setName(event.target.value)} required maxLength={80} autoComplete="off" className="input mt-1 w-full" placeholder="Ej. Mercado o viaje a la costa" />
      </label>
      <div>
        <label htmlFor={`${id}-description`} className="block text-sm font-medium text-ledger-text">¿Para qué usarás esta categoría?</label>
        <textarea id={`${id}-description`} name="description" value={description} onChange={(event) => setDescription(event.target.value)} required maxLength={300} rows={3} className="input mt-1 w-full" aria-describedby={`${id}-help`} placeholder="Explica qué gastos o propósitos incluirás aquí." />
        <p id={`${id}-help`} className="mt-1 text-xs text-ledger-muted">La explicación se guarda y podrás editarla. {description.length}/300 caracteres.</p>
      </div>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-ledger-line pt-4">
      <p className="max-w-xl text-xs leading-5 text-ledger-muted">Crear la categoría no asigna dinero. Al registrar un ingreso o una transferencia podrás asignarla a una cuenta sin bolsillos o a un bolsillo.</p>
      <SaveButton />
    </div>
  </form>
}

export function CategoryDescriptionEditor({ categoryId, description, redirectTo }: { categoryId: string; description: string | null; redirectTo: string }) {
  const id = useId()
  return <details className="mt-3 text-sm"><summary className="inline-flex min-h-11 cursor-pointer items-center font-medium text-ledger-green underline underline-offset-4">{description ? 'Editar explicación' : 'Añadir explicación de uso'}</summary>
    <form action={updateCategoryDescription} className="mt-2 space-y-3">
      <input type="hidden" name="category_id" value={categoryId} /><input type="hidden" name="redirect_to" value={redirectTo} />
      <label htmlFor={id} className="block text-sm font-medium text-ledger-text">¿Para qué usas esta categoría?</label>
      <textarea id={id} name="description" required maxLength={300} defaultValue={description ?? ''} rows={3} className="input w-full" placeholder="Explica su propósito y qué gastos incluye." />
      <SaveButton editing />
    </form>
  </details>
}
