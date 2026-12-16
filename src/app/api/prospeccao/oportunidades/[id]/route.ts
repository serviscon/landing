import { eq } from 'drizzle-orm'
import { type NextRequest, NextResponse } from 'next/server'
import { database, prospeccaoOportunidadesTable } from '@/db'
import { verifyToken } from '@/lib/auth'
import { emailValido, lerOportunidade } from '@/lib/oportunidades'

function isAdmin(request: NextRequest) {
  const token = request.cookies.get('admin_token')?.value
  return Boolean(token && verifyToken(token))
}

function agora() {
  return new Date().toISOString().replace('T', ' ').slice(0, 19)
}

/**
 * PATCH (apenas admin): { status: 'nova' | 'aprovada' | 'descartada' } muda o status;
 * os demais campos, quando enviados, editam a oportunidade.
 * Depois que vai para a planilha (e-mail ou WhatsApp), a oportunidade não muda mais aqui: o contato passa a
 * ser controlado na aba CONTATOS.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!isAdmin(request)) {
    return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  }

  try {
    const { id } = await params
    const corpo = await request.json().catch(() => null)
    if (!corpo || typeof corpo !== 'object') {
      return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })
    }

    const [atual] = await database
      .select()
      .from(prospeccaoOportunidadesTable)
      .where(eq(prospeccaoOportunidadesTable.id, Number(id)))
      .all()
    if (!atual) {
      return NextResponse.json({ error: 'Oportunidade não encontrada' }, { status: 404 })
    }
    if (atual.status === 'na_planilha' || atual.status === 'whatsapp_na_planilha') {
      return NextResponse.json({ error: 'Este contato já está na planilha. Altere-o na aba CONTATOS.' }, { status: 409 })
    }

    let mudancas: Partial<typeof prospeccaoOportunidadesTable.$inferInsert> = {}

    if ('empresa' in corpo) {
      const { dados, erros } = lerOportunidade(corpo)
      if (erros.length > 0) {
        return NextResponse.json({ error: erros.join('. ') }, { status: 400 })
      }
      mudancas = { ...dados }
    }

    if ('status' in corpo) {
      const status = corpo.status
      if (status !== 'nova' && status !== 'aprovada' && status !== 'descartada' && status !== 'whatsapp_enviado') {
        return NextResponse.json({ error: 'Status inválido' }, { status: 400 })
      }
      mudancas.status = status
      if (status === 'whatsapp_enviado') {
        const zap = mudancas.whatsapp !== undefined ? mudancas.whatsapp : atual.whatsapp
        if (!zap) {
          return NextResponse.json({ error: 'Para marcar como enviado pelo WhatsApp, informe o WhatsApp da empresa.' }, { status: 400 })
        }
        mudancas.whatsappEnviadoEm = agora()
      } else if (atual.status === 'whatsapp_enviado') {
        mudancas.whatsappEnviadoEm = null // desfez o envio antes de a planilha registrar
      }
    }

    // Só vai para a planilha quem tem e-mail
    const statusFinal = mudancas.status ?? atual.status
    const emailFinal = mudancas.email !== undefined ? mudancas.email : atual.email
    if (statusFinal === 'aprovada' && !(emailFinal && emailValido(emailFinal))) {
      return NextResponse.json({ error: 'Para adicionar à planilha de envios, informe o e-mail da empresa.' }, { status: 400 })
    }

    const [atualizada] = await database
      .update(prospeccaoOportunidadesTable)
      .set({ ...mudancas, updatedAt: agora() })
      .where(eq(prospeccaoOportunidadesTable.id, atual.id))
      .returning()
    return NextResponse.json(atualizada, { status: 200 })
  } catch (error) {
    console.error('PATCH /api/prospeccao/oportunidades/[id] error:', error)
    return NextResponse.json({ error: 'Erro ao atualizar a oportunidade' }, { status: 500 })
  }
}
