import { eq, inArray } from 'drizzle-orm'
import { type NextRequest, NextResponse } from 'next/server'
import { database, prospeccaoDescadastrosTable, prospeccaoOportunidadesTable, prospeccaoPainelTable } from '@/db'
import { verifyToken } from '@/lib/auth'
import { emailValido, FONTE_MANUAL, SEGMENTOS, SERVICOS } from '@/lib/oportunidades'

/**
 * POST (apenas admin): e-mails digitados no painel. Entram direto na fila da planilha
 * (status "aprovada") e viram linhas na aba CONTATOS na próxima sincronização.
 * Corpo: { contatos: [{ email, empresa?, nome?, segmento?, cidade?, servico?, frase?, observacao? }] }
 * Não repete e-mail já cadastrado no painel, já na planilha ou que pediu descadastro.
 */

const MAX_POR_VEZ = 200

function texto(valor: unknown, max = 200) {
  return typeof valor === 'string' ? valor.trim().slice(0, max) : ''
}

function daLista(valor: unknown, lista: string[]) {
  const escolhido = texto(valor)
  return lista.includes(escolhido) ? escolhido : null
}

export async function POST(request: NextRequest) {
  const token = request.cookies.get('admin_token')?.value
  if (!token || !verifyToken(token)) {
    return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  }

  try {
    const corpo = await request.json().catch(() => null)
    const recebidos: Record<string, unknown>[] = Array.isArray(corpo?.contatos) ? corpo.contatos : []
    if (recebidos.length === 0) {
      return NextResponse.json({ error: 'Informe pelo menos um e-mail.' }, { status: 400 })
    }
    if (recebidos.length > MAX_POR_VEZ) {
      return NextResponse.json({ error: `Envie no máximo ${MAX_POR_VEZ} e-mails por vez.` }, { status: 400 })
    }

    const invalidos: string[] = []
    const contatos = recebidos.flatMap(c => {
      const email = texto(c.email).toLowerCase()
      if (!emailValido(email)) {
        invalidos.push(texto(c.email) || '(vazio)')
        return []
      }
      return [
        {
          empresa: texto(c.empresa),
          cargo: FONTE_MANUAL,
          fonte: FONTE_MANUAL,
          email,
          emailOrigem: 'Outro',
          nome: texto(c.nome, 100) || null,
          segmento: daLista(c.segmento, SEGMENTOS),
          cidade: texto(c.cidade, 100) || null,
          servico: daLista(c.servico, SERVICOS),
          frase: texto(c.frase, 500) || null,
          observacao: texto(c.observacao, 1000) || null,
          status: 'aprovada',
        },
      ]
    })

    // E-mails repetidos: no próprio envio, já no painel, já na planilha ou descadastrados
    const emails = [...new Set(contatos.map(c => c.email))]
    const noPainel =
      emails.length === 0
        ? []
        : await database
            .select({ email: prospeccaoOportunidadesTable.email })
            .from(prospeccaoOportunidadesTable)
            .where(inArray(prospeccaoOportunidadesTable.email, emails))
            .all()
    const descadastrados =
      emails.length === 0
        ? []
        : await database
            .select({ email: prospeccaoDescadastrosTable.email })
            .from(prospeccaoDescadastrosTable)
            .where(inArray(prospeccaoDescadastrosTable.email, emails))
            .all()
    const [foto] = await database.select().from(prospeccaoPainelTable).where(eq(prospeccaoPainelTable.id, 1)).all()
    const naPlanilha = new Set(
      ((foto?.dados as { contatos?: { email?: string }[] } | undefined)?.contatos ?? []).map(c => String(c.email ?? '').trim().toLowerCase())
    )

    const jaCadastrados = new Set(noPainel.map(c => c.email))
    const saiu = new Set(descadastrados.map(c => c.email))
    const vistos = new Set<string>()
    const repetidos: string[] = []
    const descadastradosLista: string[] = []
    const novos = contatos.filter(c => {
      if (saiu.has(c.email)) {
        descadastradosLista.push(c.email)
        return false
      }
      if (vistos.has(c.email) || jaCadastrados.has(c.email) || naPlanilha.has(c.email)) {
        repetidos.push(c.email)
        return false
      }
      vistos.add(c.email)
      return true
    })

    if (novos.length > 0) {
      await database.insert(prospeccaoOportunidadesTable).values(novos)
    }

    return NextResponse.json(
      { adicionados: novos.length, repetidos, invalidos, descadastrados: descadastradosLista },
      { status: novos.length > 0 ? 201 : 200 }
    )
  } catch (error) {
    console.error('POST /api/prospeccao/manual error:', error)
    return NextResponse.json({ error: 'Erro ao adicionar os e-mails' }, { status: 500 })
  }
}
