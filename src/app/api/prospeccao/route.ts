import { eq } from 'drizzle-orm'
import { type NextRequest, NextResponse } from 'next/server'
import { database, prospeccaoPainelTable, prospeccaoRemocoesTable } from '@/db'
import { verifyToken } from '@/lib/auth'

/**
 * Painel de prospecção (apenas admin): mostra a última foto da planilha
 * "PROSPECÇÃO ATIVA - E-MAILS", que o Apps Script dela envia para /api/prospeccao/sync.
 */

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const token = request.cookies.get('admin_token')?.value
  if (!token || !verifyToken(token)) {
    return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  }

  try {
    const [registro] = await database.select().from(prospeccaoPainelTable).where(eq(prospeccaoPainelTable.id, 1)).all()
    if (!registro) {
      return NextResponse.json(
        { error: 'A planilha ainda não enviou dados. Rode a função "sincronizar" no Apps Script da planilha (ou use o menu Prospecção → Atualizar painel do site).' },
        { status: 404 }
      )
    }
    const removendo = (await database.select({ email: prospeccaoRemocoesTable.email }).from(prospeccaoRemocoesTable).all()).map(r => r.email)
    return NextResponse.json({ ...(registro.dados as object), sincronizadoEm: registro.updatedAt, removendo }, { status: 200 })
  } catch (error) {
    console.error('GET /api/prospeccao error:', error)
    return NextResponse.json({ error: 'Erro ao carregar a prospecção' }, { status: 500 })
  }
}
