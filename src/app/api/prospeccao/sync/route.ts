import { and, eq, inArray } from 'drizzle-orm'
import { type NextRequest, NextResponse } from 'next/server'
import { database, prospeccaoDescadastrosTable, prospeccaoEnviosTable, prospeccaoOportunidadesTable, prospeccaoPainelTable, prospeccaoRemocoesTable } from '@/db'
import { type EnvioRecebido, lerEnvio } from '@/lib/envios-prospeccao'
import { iguais, segredoProspeccao } from '@/lib/prospeccao'
import { FONTE_EMPRESA_POTENCIAL, FONTE_MANUAL } from '@/lib/oportunidades'

/**
 * Chamado pelo Apps Script da planilha de prospecção (função sincronizar):
 * recebe a foto atual da planilha para o painel e devolve quem pediu descadastro e as
 * oportunidades aprovadas no painel, que a planilha acrescenta à aba CONTATOS.
 * A planilha confirma em `adicionados` (ids) as que já entraram, e elas saem da fila.
 * Os contatos marcados como enviados pelo WhatsApp saem em `whatsappEnviados` e a planilha confirma
 * em `adicionadosWhatsapp` quando já estão na aba WHATSAPP.
 */
export async function POST(request: NextRequest) {
  const segredo = segredoProspeccao()
  const corpo = await request.json().catch(() => null)
  if (!segredo || !corpo || typeof corpo.secret !== 'string' || !iguais(corpo.secret, segredo)) {
    return NextResponse.json({ ok: false, error: 'não autorizado' }, { status: 401 })
  }

  try {
    if (corpo.painel && typeof corpo.painel === 'object') {
      const agora = new Date().toISOString().replace('T', ' ').slice(0, 19)
      await database
        .insert(prospeccaoPainelTable)
        .values({ id: 1, dados: corpo.painel, updatedAt: agora })
        .onConflictDoUpdate({ target: prospeccaoPainelTable.id, set: { dados: corpo.painel, updatedAt: agora } })
    }

    // Registro permanente dos envios: cada linha entra uma vez só e nunca é apagada
    let enviosNovos = 0
    if (Array.isArray(corpo.envios) && corpo.envios.length > 0) {
      const origem = corpo.origemEnvios === 'gmail' ? 'gmail' : 'planilha'
      const linhas = (corpo.envios as EnvioRecebido[]).slice(0, 20000).flatMap(e => {
        const lido = lerEnvio(e, origem)
        return lido ? [lido] : []
      })
      for (let i = 0; i < linhas.length; i += 200) {
        const lote = linhas.slice(i, i + 200)
        const gravados = await database.insert(prospeccaoEnviosTable).values(lote).onConflictDoNothing().returning({ id: prospeccaoEnviosTable.id })
        enviosNovos += gravados.length
      }
    }

    // Recuperação: dados conhecidos pelo painel dos e-mails que a planilha perdeu
    const consultar = Array.isArray(corpo.consultar)
      ? corpo.consultar.filter((e: unknown) => typeof e === 'string').map((e: string) => e.trim().toLowerCase()).slice(0, 2000)
      : []
    const conhecidos =
      consultar.length === 0
        ? []
        : await database.select().from(prospeccaoOportunidadesTable).where(inArray(prospeccaoOportunidadesTable.email, consultar)).all()
    const contatosConhecidos = Object.fromEntries(
      conhecidos.map(o => [
        o.email,
        { empresa: o.empresa, nome: o.nome ?? '', segmento: o.segmento ?? '', cidade: o.cidade ?? '', servico: o.servico ?? '', frase: o.frase ?? '' },
      ])
    )

    const adicionados = Array.isArray(corpo.adicionados)
      ? corpo.adicionados.map(Number).filter((id: number) => Number.isInteger(id) && id > 0)
      : []
    if (adicionados.length > 0) {
      const agora = new Date().toISOString().replace('T', ' ').slice(0, 19)
      await database
        .update(prospeccaoOportunidadesTable)
        .set({ status: 'na_planilha', enviadaPlanilhaEm: agora, updatedAt: agora })
        .where(and(inArray(prospeccaoOportunidadesTable.id, adicionados), eq(prospeccaoOportunidadesTable.status, 'aprovada')))
    }

    const adicionadosWhatsapp = Array.isArray(corpo.adicionadosWhatsapp)
      ? corpo.adicionadosWhatsapp.map(Number).filter((id: number) => Number.isInteger(id) && id > 0)
      : []
    if (adicionadosWhatsapp.length > 0) {
      const agora = new Date().toISOString().replace('T', ' ').slice(0, 19)
      await database
        .update(prospeccaoOportunidadesTable)
        .set({ status: 'whatsapp_na_planilha', enviadaPlanilhaEm: agora, updatedAt: agora })
        .where(and(inArray(prospeccaoOportunidadesTable.id, adicionadosWhatsapp), eq(prospeccaoOportunidadesTable.status, 'whatsapp_enviado')))
    }

    // Remoções que a planilha já fez saem da fila
    const removidos = Array.isArray(corpo.removidos)
      ? corpo.removidos.filter((e: unknown) => typeof e === 'string').map((e: string) => e.trim().toLowerCase())
      : []
    if (removidos.length > 0) {
      await database.delete(prospeccaoRemocoesTable).where(inArray(prospeccaoRemocoesTable.email, removidos))
    }
    const remover = (await database.select({ email: prospeccaoRemocoesTable.email }).from(prospeccaoRemocoesTable).all()).map(r => r.email)

    const descadastros = await database.select({ email: prospeccaoDescadastrosTable.email }).from(prospeccaoDescadastrosTable).all()
    const aprovadas = await database
      .select()
      .from(prospeccaoOportunidadesTable)
      .where(eq(prospeccaoOportunidadesTable.status, 'aprovada'))
      .all()
    const novosContatos = aprovadas
      .filter(o => o.email)
      .map(o => ({
        id: o.id,
        empresa: o.empresa,
        email: o.email,
        segmento: o.segmento ?? '',
        cidade: o.cidade ?? '',
        servico: o.servico ?? '',
        nome: o.nome ?? '',
        frase: o.frase ?? '',
        observacao:
          o.fonte === FONTE_MANUAL
            ? [FONTE_MANUAL, o.observacao].filter(Boolean).join(' · ')
            : [o.fonte === FONTE_EMPRESA_POTENCIAL ? o.cargo : `Vaga: ${o.cargo} (${o.fonte})`, o.link, o.observacao].filter(Boolean).join(' · '),
      }))

    const enviadosWhatsapp = await database
      .select()
      .from(prospeccaoOportunidadesTable)
      .where(eq(prospeccaoOportunidadesTable.status, 'whatsapp_enviado'))
      .all()
    const whatsappEnviados = enviadosWhatsapp
      .filter(o => o.whatsapp)
      .map(o => ({
        id: o.id,
        empresa: o.empresa,
        whatsapp: o.whatsapp,
        cargo: o.cargo,
        link: o.link ?? '',
        segmento: o.segmento ?? '',
        servico: o.servico ?? '',
        cidade: o.cidade ?? '',
        observacao: o.observacao ?? '',
        enviadoEm: o.whatsappEnviadoEm ?? '', // "AAAA-MM-DD HH:MM:SS" em UTC
      }))

    return NextResponse.json(
      { ok: true, descadastros: descadastros.map(d => d.email), novosContatos, whatsappEnviados, remover, enviosNovos, contatosConhecidos },
      { status: 200 }
    )
  } catch (error) {
    console.error('POST /api/prospeccao/sync error:', error)
    return NextResponse.json({ ok: false, error: 'Erro ao sincronizar' }, { status: 500 })
  }
}
