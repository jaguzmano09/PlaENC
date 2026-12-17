export const TELEGRAM_MENU = {
  expense: '➖ Registrar gasto',
  income: '➕ Registrar ingreso',
  today: '📍 Ver mi día',
  month: '📊 Ver mi mes',
  help: '🌿 Cómo usar PlaENC',
  resume: '↩️ Continuar borrador',
  home: '🏠 Menú principal',
} as const

export const TELEGRAM_INLINE_MENU = [
  [{ text: TELEGRAM_MENU.expense, callback_data: 'nav:expense' }, { text: TELEGRAM_MENU.income, callback_data: 'nav:income' }],
  [{ text: TELEGRAM_MENU.today, callback_data: 'nav:today' }, { text: TELEGRAM_MENU.month, callback_data: 'nav:month' }],
  [{ text: TELEGRAM_MENU.resume, callback_data: 'nav:resume' }, { text: TELEGRAM_MENU.help, callback_data: 'nav:help' }],
]

export function menuLabelForCallback(id: string) {
  const labels: Record<string, string> = { 'nav:menu': TELEGRAM_MENU.home, 'nav:expense': TELEGRAM_MENU.expense, 'nav:income': TELEGRAM_MENU.income, 'nav:today': TELEGRAM_MENU.today, 'nav:month': TELEGRAM_MENU.month, 'nav:resume': TELEGRAM_MENU.resume, 'nav:help': TELEGRAM_MENU.help }
  return labels[id] ?? ''
}

export const TELEGRAM_HELP = `CÓMO USAR PLAENC

• Elige «Registrar gasto» y envía el monto y la descripción, o escribe directamente «Gasté 5000 en café».
• Para un ingreso, elige «Registrar ingreso» o escribe «Recibí 500.000 por salario». Usa coma para decimales, por ejemplo 12,50.
• Revisa los datos, elige cuenta y bolsillo, y confirma antes de guardar. Si el destino de un ingreso no tiene categoría, podrás elegirla.
• Consulta «Ver mi día» o «Ver mi mes» sin perder un borrador en curso.
• Escribe «cancelar» para descartar un borrador. Tus movimientos confirmados permanecen en PlaENC.
• Toca «Menú principal» debajo de cualquier respuesta para ver todas las opciones.

Los chats con bots de Telegram no tienen cifrado de extremo a extremo. No envíes contraseñas, códigos ni datos de tarjetas.`

export function shouldAskToReplaceDraft(stage: string, parsedComplete: boolean, beginsExpense: boolean, text: string) {
  return stage !== 'awaiting_correction' && parsedComplete && (beginsExpense || /^\$?\s*\d/.test(text.trim()))
}
