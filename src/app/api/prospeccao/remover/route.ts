import { and, eq, inArray } from 'drizzle-orm'
import { type NextRequest, NextResponse } from 'next/server'
import { database, prospeccaoOportunidadesTable, prospeccaoPainelTable, prospeccaoRemocoesTable } from '@/db'
import { verifyToken } from '@/lib/auth'

/**
 * POST (apenas admin): { email } tira o contato da prospecção.
 * - Se ainda estava só na fila do painel, sai da fila e pronto.
 * - Se já está na planilha, entra na fila de remoção: a planilha apaga a linha da aba
 *   CONTATOS na próxima sincronização (de hora em hora ou pelo menu) e para de enviar.
 * O histórico de envios (aba ENVIOS) é mantido.
 */
export async function POST(request: NextRequest) {
  const token = request.cookies.get('admin_token')?.value
  if (!token || !verifyToken(token)) {
    return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  }

  try {
    const corpo = await request.json().catch(() => null)
    const email = typeof corpo?.email === 'string' ? corpo.email.trim().toLowerCase() : ''
    // Aceita também e-mail mal digitado na planilha (marcado como "E-mail inválido"), para poder apagar a linha
    if (!email || email.length > 200) {
      return NextResponse.json({ error: 'Informe o e-mail do contato' }, { status: 400 })
    }

    // Some do painel (fila ou já enviado para a planilha): pode ser cadastrado de novo depois
    await database
      .delete(prospeccaoOportunidadesTable)
      .where(and(eq(prospeccaoOportunidadesTable.email, email), inArray(prospeccaoOportunidadesTable.status, ['nova', 'aprovada', 'na_planilha', 'descartada'])))

    const [foto] = await database.select().from(prospeccaoPainelTable).where(eq(prospeccaoPainelTable.id, 1)).all()
    const naPlanilha = ((foto?.dados as { contatos?: { email?: string }[] } | undefined)?.contatos ?? []).some(
      c => String(c.email ?? '').trim().toLowerCase() === email
    )
    if (naPlanilha) {
      await database.insert(prospeccaoRemocoesTable).values({ email }).onConflictDoNothing()
    }

    return NextResponse.json({ ok: true, aguardandoPlanilha: naPlanilha }, { status: 200 })
  } catch (error) {
    console.error('POST /api/prospeccao/remover error:', error)
    return NextResponse.json({ error: 'Erro ao remover o contato' }, { status: 500 })
  }
}
