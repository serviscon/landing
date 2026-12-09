import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * Prospecção por e-mail (scripts/planilha-prospeccao.gs).
 * O mesmo segredo fica no script (SEGREDO) e na Vercel (PROSPECCAO_SECRET).
 */
export function segredoProspeccao(): string | null {
  return process.env.PROSPECCAO_SECRET || null
}

export function normalizarEmail(email: string) {
  return email.trim().toLowerCase()
}

// Igual a tokenDescadastro() do Apps Script: HMAC-SHA256 em base64 "web safe", 24 caracteres
export function tokenDescadastro(email: string, segredo: string) {
  return createHmac('sha256', segredo).update(`prospeccao:${normalizarEmail(email)}`).digest('base64url').slice(0, 24)
}

export function iguais(a: string, b: string) {
  const bufferA = Buffer.from(a)
  const bufferB = Buffer.from(b)
  return bufferA.length === bufferB.length && timingSafeEqual(bufferA, bufferB)
}

export function tokenValido(email: string, token: string, segredo: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && iguais(token, tokenDescadastro(email, segredo))
}
