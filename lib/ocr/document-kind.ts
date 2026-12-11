export type ReceiptDocumentKind = 'transfer' | 'unclassified'

export function classifyReceiptDocument(text: string): ReceiptDocumentKind {
  const normalized = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const transferHeader = /\b(?:comprobante|constancia|soporte|detalle)\s+(?:de\s+)?transferencia\b/.test(normalized)
  const completedTransfer = /\b(?:transferencia\s+(?:exitosa|realizada|completada|aprobada)|transferiste|enviaste\s+(?:dinero|una\s+transferencia)|dinero\s+enviado|envio\s+(?:de\s+)?dinero\s+(?:exitoso|realizado))\b/.test(normalized)
  const endpoints = /\b(?:cuenta|bolsillo|destinatario|beneficiario)\s+(?:de\s+)?(?:origen|destino|remitente)\b/.test(normalized)
    || /\b(?:desde|origen)\s*[:\-]/.test(normalized) && /\b(?:para|destino|destinatario)\s*[:\-]/.test(normalized)
  return transferHeader || completedTransfer && endpoints ? 'transfer' : 'unclassified'
}
