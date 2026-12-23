import type { EnvioProspeccao } from '@/db/schema'

/**
 * Registro permanente dos envios da prospecção (tabela prospeccao_envios).
 * A planilha manda as linhas das abas ENVIOS e WHATSAPP a cada sincronização; o site guarda
 * cada uma uma vez só (pela chave) e nunca apaga. O painel e o relatório contam por aqui.
 */

export const NOMES_ETAPAS = ['Apresentação', 'Serviços', 'Diferenciais', 'Último contato']

export type EnvioRecebido = {
  canal?: unknown
  dataHora?: unknown
  empresa?: unknown
  nome?: unknown
  destino?: unknown
  segmento?: unknown
  etapa?: unknown
  assunto?: unknown
  resultado?: unknown
}

type NovoEnvio = Omit<EnvioProspeccao, 'id' | 'createdAt'>

const texto = (valor: unknown, max = 300) => (typeof valor === 'string' ? valor.trim().slice(0, max) : '')

/** Valida uma linha vinda da planilha. dataHora: "dd/MM/aaaa HH:mm" */
export function lerEnvio(bruto: EnvioRecebido, origem: 'planilha' | 'gmail'): NovoEnvio | null {
  const canal = bruto.canal === 'whatsapp' ? 'whatsapp' : 'email'
  const dataHora = texto(bruto.dataHora, 20)
  const partes = /^(\d{2})\/(\d{2})\/(\d{4})(?: (\d{2}):(\d{2}))?/.exec(dataHora)
  const destino = canal === 'email' ? texto(bruto.destino, 200).toLowerCase() : texto(bruto.destino, 40).replace(/\D/g, '')
  const resultado = texto(bruto.resultado, 300)
  if (!partes || !destino || !resultado) return null

  const dia = `${partes[3]}-${partes[2]}-${partes[1]}`
  const etapa = texto(bruto.etapa, 10)
  // O mesmo contato não recebe dois e-mails da mesma etapa no mesmo dia
  const chave = [canal, destino, etapa, dia, resultado.replace(/:.*$/, '')].join('|')
  return {
    chave,
    canal,
    dataHora: partes[4] ? `${partes[1]}/${partes[2]}/${partes[3]} ${partes[4]}:${partes[5]}` : `${partes[1]}/${partes[2]}/${partes[3]}`,
    dia,
    mes: dia.slice(0, 7),
    empresa: texto(bruto.empresa, 200) || null,
    nome: texto(bruto.nome, 100) || null,
    destino,
    segmento: texto(bruto.segmento, 100) || null,
    etapa: etapa || null,
    assunto: texto(bruto.assunto, 300) || null,
    resultado,
    origem,
  }
}

export type MesRelatorio = {
  enviados: number
  contatosAlcancados: number
  novosContatos: number
  porEtapa: Record<string, number>
  porSegmento: Record<string, number>
  respostas: number
  devolvidos: number
  descadastros: number
  removidos: number
  falhas: number
  whatsapp: number
}

const vazio = (): MesRelatorio => ({
  enviados: 0,
  contatosAlcancados: 0,
  novosContatos: 0,
  porEtapa: {},
  porSegmento: {},
  respostas: 0,
  devolvidos: 0,
  descadastros: 0,
  removidos: 0,
  falhas: 0,
  whatsapp: 0,
})

/** Totais por mês, no mesmo formato que o relatório do painel usa */
export function relatorioDosEnvios(envios: Pick<EnvioProspeccao, 'canal' | 'mes' | 'destino' | 'segmento' | 'etapa' | 'resultado'>[]) {
  const meses: Record<string, MesRelatorio> = {}
  const porMes: Record<string, Set<string>> = {}
  const mesesPorContato: Record<string, string[]> = {}

  for (const e of envios) {
    meses[e.mes] ??= vazio()
    const m = meses[e.mes]
    if (e.canal === 'whatsapp') {
      m.whatsapp++
      continue
    }
    const r = e.resultado
    if (r === 'Enviado') {
      m.enviados++
      const etapa = Number((e.etapa ?? '').split('/')[0]) || 0
      const nome = NOMES_ETAPAS[etapa - 1] ?? `E-mail ${etapa}`
      m.porEtapa[nome] = (m.porEtapa[nome] ?? 0) + 1
      if (etapa === 1) m.novosContatos++
      const segmento = e.segmento || 'Sem segmento'
      m.porSegmento[segmento] = (m.porSegmento[segmento] ?? 0) + 1
      porMes[e.mes] ??= new Set()
      if (!porMes[e.mes].has(e.destino)) {
        porMes[e.mes].add(e.destino)
        m.contatosAlcancados++
        mesesPorContato[e.destino] ??= []
        mesesPorContato[e.destino].push(e.mes)
      }
    } else if (r.startsWith('Respondeu')) m.respostas++
    else if (r.startsWith('E-mail voltou')) m.devolvidos++
    else if (r === 'Descadastrou-se') m.descadastros++
    else if (r === 'Removido pelo painel') m.removidos++
    else if (r.startsWith('Falhou')) m.falhas++
  }

  return { etapas: NOMES_ETAPAS, meses, alcance: Object.values(mesesPorContato) }
}
