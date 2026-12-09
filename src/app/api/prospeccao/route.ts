import { type NextRequest, NextResponse } from 'next/server'
import { verifyToken } from '@/lib/auth'

/**
 * Painel de prospecção (apenas admin): lê a planilha "PROSPECÇÃO ATIVA - E-MAILS" pelo
 * Apps Script dela (scripts/planilha-prospeccao.gs), publicado como app da Web.
 * Variáveis: PROSPECCAO_WEBHOOK_URL e PROSPECCAO_WEBHOOK_SECRET.
 */

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const token = request.cookies.get('admin_token')?.value
  if (!token || !verifyToken(token)) {
    return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  }

  const url = process.env.PROSPECCAO_WEBHOOK_URL
  const secret = process.env.PROSPECCAO_WEBHOOK_SECRET
  if (!url || !secret) {
    return NextResponse.json(
      { error: 'Painel ainda não conectado à planilha: faltam as variáveis PROSPECCAO_WEBHOOK_URL e PROSPECCAO_WEBHOOK_SECRET na Vercel.' },
      { status: 503 }
    )
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, acao: 'painel' }),
      redirect: 'follow',
      cache: 'no-store',
    })
    const dados = await response.json().catch(() => null)
    if (!response.ok || !dados?.ok) {
      console.error('Prospecção: erro ao ler a planilha', response.status, dados?.error)
      return NextResponse.json({ error: 'Não foi possível ler a planilha agora. Tente novamente em instantes.' }, { status: 502 })
    }
    return NextResponse.json(dados, { status: 200 })
  } catch (error) {
    console.error('GET /api/prospeccao error:', error)
    return NextResponse.json({ error: 'Erro ao carregar a prospecção' }, { status: 500 })
  }
}
