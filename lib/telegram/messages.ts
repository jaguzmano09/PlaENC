import 'server-only'
import { TELEGRAM_MENU_KEYBOARD } from './menu'

export function telegramWelcomeMessage(captureEnabled: boolean) {
  const instructions = `🌿 PLAENC · PLATA EN CONTEXTO

¡Hola! Tu cuenta de Telegram ya está vinculada. ¿Qué quieres hacer hoy? Elige una opción del menú que aparece bajo el chat.

REGISTRA UN GASTO
1. Envía el monto y la descripción, por ejemplo: «Gasté 10000 en almuerzo» o simplemente «10000 en almuerzo».
2. Confirma o corrige el monto y la descripción.
3. Elige la cuenta o el bolsillo donde salió el dinero; puedes tocar los botones de las opciones.
4. Revisa el resumen final y confirma para guardarlo.

✓ Solo se registra cuando confirmas. Escribe «cancelar» para descartar el borrador.

TU DINERO EN CONTEXTO
Escribe /mes para ver tus movimientos del mes o /hoy para consultar el día. Puedes alternar entre ambos con los botones.

Los mensajes a bots no tienen cifrado de extremo a extremo: no envíes contraseñas, códigos ni datos de tarjetas.`
  return captureEnabled
    ? instructions
    : `${instructions}\n\nEl registro de gastos por Telegram está temporalmente en preparación; tus mensajes todavía no se guardarán.`
}

export async function sendTelegramWelcome(botToken: string, chatId: number | string, captureEnabled: boolean) {
  try {
    const response = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: telegramWelcomeMessage(captureEnabled), reply_markup: { keyboard: TELEGRAM_MENU_KEYBOARD, resize_keyboard: true, is_persistent: true }, link_preview_options: { is_disabled: true } }),
      signal: AbortSignal.timeout(5000), cache: 'no-store',
    })
    return response.ok
  } catch { return false }
}
