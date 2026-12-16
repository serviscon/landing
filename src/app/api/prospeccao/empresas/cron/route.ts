import { type NextRequest, NextResponse } from 'next/server'
import { buscarEmpresasPotenciais } from '@/lib/buscar-empresas-potenciais'

/**
 * Busca diária automática (cron da Vercel, vercel.json): completa os 5 e-mails de empresas do dia.
 * A Vercel envia "Authorization: Bearer CRON_SECRET" quando CRON_SECRET existe; sem ele, aceita só
 * o agente "vercel-cron". Mesmo que alguém chame, o efeito é só completar a meta do dia.
 */

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(request: NextRequest) {
  const segredo = process.env.CRON_SECRET
  const autorizado = segredo
    ? request.headers.get('authorization') === `Bearer ${segredo}`
    : (request.headers.get('user-agent') ?? '').startsWith('vercel-cron')
  if (!autorizado) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }
  try {
    return NextResponse.json(await buscarEmpresasPotenciais())
  } catch (error) {
    console.error('GET /api/prospeccao/empresas/cron error:', error)
    return NextResponse.json({ error: 'Erro ao buscar empresas' }, { status: 500 })
  }
}
