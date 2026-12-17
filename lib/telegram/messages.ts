import 'server-only'

export function telegramWelcomeMessage(captureEnabled: boolean) {
  const instructions = `🌿 PLAENC · PLATA EN CONTEXTO

¡Hola! Tu cuenta de Telegram ya está vinculada. ¿Qué quieres hacer hoy? Toca «Menú principal» debajo de mis mensajes para ver las opciones.

REGISTRA UN GASTO
1. Envía el monto y la descripción, por ejemplo: «Gasté 10000 en almuerzo» o simplemente «10000 en almuerzo».
2. Confirma o corrige el monto y la descripción.
3. Elige la cuenta o el bolsillo donde salió el dinero; puedes tocar los botones de las opciones.
4. Revisa el resumen final y confirma para guardarlo.

REGISTRA UN INGRESO
Elige «Registrar ingreso» o escribe «Recibí 500.000 por salario». Para decimales usa coma: 12,50. Elige el destino y confirma antes de guardar.

✓ Solo se registra cuando confirmas. Escribe «cancelar» para descartar el borrador.

TU DINERO EN CONTEXTO
Elige «Ver mi mes» o «Ver mi día» en el menú para consultar tus movimientos confirmados.

Los mensajes a bots no tienen cifrado de extremo a extremo: no envíes contraseñas, códigos ni datos de tarjetas.`
  return captureEnabled
    ? instructions
    : `${instructions}\n\nEl registro de movimientos por Telegram está pausado; tus mensajes todavía no se guardarán.`
}

export async function sendTelegramWelcome(botToken: string, chatId: number | string, captureEnabled: boolean) {
  try {
    const response = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: telegramWelcomeMessage(captureEnabled), reply_markup: { inline_keyboard: [[{ text: '🏠 Menú principal', callback_data: 'nav:menu' }]] }, link_preview_options: { is_disabled: true } }),
      signal: AbortSignal.timeout(5000), cache: 'no-store',
    })
    return response.ok
  } catch { return false }
}
