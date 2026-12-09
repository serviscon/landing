import { type NextRequest, NextResponse } from 'next/server'
import { database, prospeccaoDescadastrosTable } from '@/db'
import { normalizarEmail, segredoProspeccao, tokenValido } from '@/lib/prospeccao'

// POST - Confirmar descadastro (público, pelo link assinado do rodapé dos e-mails)
export async function POST(request: NextRequest) {
  try {
    const { email, t } = await request.json().catch(() => ({}))
    const segredo = segredoProspeccao()
    if (!segredo || typeof email !== 'string' || typeof t !== 'string' || !tokenValido(email, t, segredo)) {
      return NextResponse.json({ error: 'Link inválido' }, { status: 400 })
    }

    await database
      .insert(prospeccaoDescadastrosTable)
      .values({ email: normalizarEmail(email) })
      .onConflictDoNothing()

    return NextResponse.json({ ok: true }, { status: 200 })
  } catch (error) {
    console.error('POST /api/prospeccao/descadastro error:', error)
    return NextResponse.json({ error: 'Erro ao registrar o pedido' }, { status: 500 })
  }
}
