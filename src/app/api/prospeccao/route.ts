import { eq } from 'drizzle-orm'
import { type NextRequest, NextResponse } from 'next/server'
import { database, prospeccaoEnviosTable, prospeccaoPainelTable, prospeccaoRemocoesTable } from '@/db'
import { relatorioDosEnvios } from '@/lib/envios-prospeccao'
import { verifyToken } from '@/lib/auth'

/**
 * Painel de prospecção (apenas admin): mostra a última foto da planilha
 * "PROSPECÇÃO ATIVA - E-MAILS", que o Apps Script dela envia para /api/prospeccao/sync.
 * Os números de envios, o histórico e o relatório vêm do registro permanente do site
 * (prospeccao_envios), que não perde nada se linhas forem apagadas da planilha.
 */

// "dd/MM/aaaa HH:mm" -> "aaaa-MM-dd HH:mm", para ordenar
const ordem = (dataHora: string) => `${dataHora.slice(6, 10)}-${dataHora.slice(3, 5)}-${dataHora.slice(0, 2)} ${dataHora.slice(11)}`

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
    const foto = registro.dados as Record<string, unknown>

    const registros = await database.select().from(prospeccaoEnviosTable).all()
    if (registros.length === 0) {
      // A planilha ainda não manda o registro (script antigo): mostra o que ela tem
      return NextResponse.json({ ...foto, sincronizadoEm: registro.updatedAt, removendo, historicoPermanente: false }, { status: 200 })
    }

    const emails = registros
      .filter(r => r.canal === 'email')
      .sort((a, b) => ordem(b.dataHora).localeCompare(ordem(a.dataHora)) || b.id - a.id)
    const hoje = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza' }) // dd/MM/aaaa
    const enviadosHojeSite = emails.filter(r => r.resultado === 'Enviado' && r.dataHora.startsWith(hoje)).length

    return NextResponse.json(
      {
        ...foto,
        sincronizadoEm: registro.updatedAt,
        removendo,
        historicoPermanente: true,
        totalEnvios: emails.length,
        totalEnviados: emails.filter(r => r.resultado === 'Enviado').length,
        enviadosHoje: Math.max(Number(foto.enviadosHoje) || 0, enviadosHojeSite),
        envios: emails.slice(0, 3000).map(r => ({
          dataHora: r.dataHora,
          empresa: r.empresa ?? '',
          nome: r.nome ?? '',
          email: r.destino,
          segmento: r.segmento ?? '',
          etapa: r.etapa ?? '',
          assunto: r.assunto ?? '',
          resultado: r.resultado,
        })),
        relatorio: relatorioDosEnvios(registros),
      },
      { status: 200 }
    )
  } catch (error) {
    console.error('GET /api/prospeccao error:', error)
    return NextResponse.json({ error: 'Erro ao carregar a prospecção' }, { status: 500 })
  }
}
