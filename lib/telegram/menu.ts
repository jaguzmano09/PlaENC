export const TELEGRAM_MENU = {
  expense: '➖ Registrar gasto',
  income: '➕ Registrar ingreso',
  today: '📍 Ver mi día',
  month: '📊 Ver mi mes',
  help: '🌿 Cómo usar PlaENC',
  resume: '↩️ Continuar borrador',
  home: '🏠 Menú principal',
} as const

export const TELEGRAM_MENU_KEYBOARD = [
  [{ text: TELEGRAM_MENU.expense }, { text: TELEGRAM_MENU.income }],
  [{ text: TELEGRAM_MENU.today }, { text: TELEGRAM_MENU.month }],
  [{ text: TELEGRAM_MENU.resume }, { text: TELEGRAM_MENU.home }],
  [{ text: TELEGRAM_MENU.help }],
]

export const TELEGRAM_HELP = `CÓMO USAR PLAENC

• Elige «Registrar gasto» y envía el monto y la descripción, o escribe directamente «Gasté 5000 en café».
• Revisa los datos, elige cuenta y bolsillo, y confirma antes de guardar.
• Consulta «Ver mi día» o «Ver mi mes» sin perder un borrador en curso.
• Escribe «cancelar» para descartar un borrador. Tus movimientos confirmados permanecen en PlaENC.

Los chats con bots de Telegram no tienen cifrado de extremo a extremo. No envíes contraseñas, códigos ni datos de tarjetas.`

export function shouldAskToReplaceDraft(stage: string, parsedComplete: boolean, beginsExpense: boolean, text: string) {
  return stage !== 'awaiting_correction' && parsedComplete && (beginsExpense || /^\$?\s*\d/.test(text.trim()))
}
