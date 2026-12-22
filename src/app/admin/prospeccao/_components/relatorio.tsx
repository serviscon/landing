'use client'

import { Download, Printer } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import type { Oportunidade } from '@/db/schema'
import { FONTE_EMPRESA_POTENCIAL, FONTE_MANUAL } from '@/lib/oportunidades'

/** Totais de um mês, calculados pela planilha (função relatorioMensal do Apps Script) */
export type Mes = {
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

// alcance: para cada contato (sem o e-mail), os meses em que recebeu e-mail; conta contatos diferentes em qualquer período
export type RelatorioPlanilha = { etapas: string[]; meses: Record<string, Mes>; alcance?: string[][] }

type EnvioPainel = { dataHora: string; email: string; segmento: string; etapa: string; resultado: string }

const ETAPAS_PADRAO = ['Apresentação', 'Serviços', 'Diferenciais', 'Último contato']

const EXPLICA_ETAPA: Record<string, string> = {
  Apresentação: '1º e-mail: apresenta a Serviscon com texto do segmento da empresa e oferece orçamento gratuito.',
  Serviços: '2º e-mail (4 dias depois): mostra todos os serviços, com os mais procurados no segmento em destaque.',
  Diferenciais: '3º e-mail (9 dias depois): números da Serviscon (resposta em 24h, implantação em 30 dias, economia média).',
  'Último contato': '4º e-mail (16 dias depois): encerra a sequência e deixa a porta aberta para conversar.',
}

const NOMES_MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

const vazio = (): Mes => ({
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

// Enquanto a planilha não manda o relatório, calcula pelos envios recentes que o painel já tem
function mesesDosEnvios(envios: EnvioPainel[]): { meses: Record<string, Mes>; alcance: string[][] } {
  const meses: Record<string, Mes> = {}
  const alcancados: Record<string, Set<string>> = {}
  const porEmail: Record<string, string[]> = {}
  for (const e of envios) {
    const partes = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(e.dataHora)
    if (!partes) continue
    const chave = `${partes[3]}-${partes[2]}`
    meses[chave] ??= vazio()
    const m = meses[chave]
    if (e.resultado === 'Enviado') {
      m.enviados++
      const etapa = Number(e.etapa.split('/')[0]) || 0
      const nome = ETAPAS_PADRAO[etapa - 1] ?? `E-mail ${etapa}`
      m.porEtapa[nome] = (m.porEtapa[nome] ?? 0) + 1
      if (etapa === 1) m.novosContatos++
      const segmento = e.segmento || 'Sem segmento'
      m.porSegmento[segmento] = (m.porSegmento[segmento] ?? 0) + 1
      alcancados[chave] ??= new Set()
      const email = e.email.trim().toLowerCase()
      if (email && !alcancados[chave].has(email)) {
        alcancados[chave].add(email)
        m.contatosAlcancados++
        porEmail[email] ??= []
        porEmail[email].push(chave)
      }
    } else if (e.resultado.startsWith('Respondeu')) m.respostas++
    else if (e.resultado.startsWith('E-mail voltou')) m.devolvidos++
    else if (e.resultado === 'Descadastrou-se') m.descadastros++
    else if (e.resultado === 'Removido pelo painel') m.removidos++
    else if (e.resultado.startsWith('Falhou')) m.falhas++
  }
  return { meses, alcance: Object.values(porEmail) }
}

function somar(a: Record<string, number>, b: Record<string, number>) {
  for (const [k, v] of Object.entries(b)) a[k] = (a[k] ?? 0) + v
}

const pct = (parte: number, total: number) => (total > 0 ? `${((parte / total) * 100).toFixed(1).replace('.', ',')}%` : '—')
const num = (n: number) => n.toLocaleString('pt-BR')

type Periodo = 'mes' | 'semestre' | 'ano'

function Barras({ dados, total }: { dados: [string, number][]; total: number }) {
  if (dados.length === 0) return <p className="text-gray-500 text-sm">Nenhum registro no período.</p>
  const maior = Math.max(...dados.map(([, v]) => v))
  return (
    <ul className="space-y-2">
      {dados.map(([rotulo, valor]) => (
        <li key={rotulo} className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate text-gray-700">{rotulo}</span>
          <span className="h-2.5 overflow-hidden rounded-full bg-gray-100">
            <span className="block h-full rounded-full bg-blue-700" style={{ width: `${(valor / maior) * 100}%` }} />
          </span>
          <span className="w-24 text-right font-semibold text-gray-900 tabular-nums">
            {num(valor)} <span className="font-normal text-gray-500">({pct(valor, total)})</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

function Cartao({ valor, rotulo, detalhe }: { valor: string; rotulo: string; detalhe?: string }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 print:break-inside-avoid">
      <div className="font-bold text-2xl text-blue-900 tabular-nums">{valor}</div>
      <div className="mt-1 font-semibold text-gray-700 text-sm">{rotulo}</div>
      {detalhe && <div className="mt-0.5 text-gray-500 text-xs">{detalhe}</div>}
    </div>
  )
}

export function Relatorio({
  relatorio,
  envios,
  remetente,
  onNaoAutenticado,
}: {
  relatorio?: RelatorioPlanilha
  envios: EnvioPainel[]
  remetente: string
  onNaoAutenticado: () => void
}) {
  const [hoje] = useState(() => new Date())
  const [periodo, setPeriodo] = useState<Periodo>('mes')
  const [ano, setAno] = useState(hoje.getFullYear())
  const [mes, setMes] = useState(hoje.getMonth() + 1)
  const [semestre, setSemestre] = useState(hoje.getMonth() < 6 ? 1 : 2)
  const [oportunidades, setOportunidades] = useState<Oportunidade[]>([])

  useEffect(() => {
    fetch('/api/prospeccao/oportunidades', { cache: 'no-store' })
      .then(async r => {
        if (r.status === 401) return onNaoAutenticado()
        const dados = await r.json()
        if (r.ok) setOportunidades(dados.oportunidades ?? [])
      })
      .catch(() => {})
  }, [onNaoAutenticado])

  const doPainel = useMemo(() => (relatorio ? null : mesesDosEnvios(envios)), [relatorio, envios])
  const meses = relatorio?.meses ?? doPainel?.meses ?? {}
  const alcance = relatorio ? relatorio.alcance : doPainel?.alcance
  const etapas = relatorio?.etapas ?? ETAPAS_PADRAO
  const completo = Boolean(relatorio)

  const anos = useMemo(() => {
    const lista = new Set([hoje.getFullYear(), ...Object.keys(meses).map(k => Number(k.slice(0, 4)))])
    return [...lista].sort((a, b) => b - a)
  }, [meses, hoje])

  // Meses (aaaa-mm) do período escolhido
  const chaves = useMemo(() => {
    const lista =
      periodo === 'mes' ? [mes] : periodo === 'semestre' ? Array.from({ length: 6 }, (_, i) => (semestre - 1) * 6 + i + 1) : Array.from({ length: 12 }, (_, i) => i + 1)
    return lista.map(m => `${ano}-${String(m).padStart(2, '0')}`)
  }, [periodo, ano, mes, semestre])

  const nomePeriodo =
    periodo === 'mes' ? `${NOMES_MES[mes - 1]} de ${ano}` : periodo === 'semestre' ? `${semestre}º semestre de ${ano}` : `ano de ${ano}`

  const total = useMemo(() => {
    const t = vazio()
    for (const chave of chaves) {
      const m = meses[chave]
      if (!m) continue
      t.enviados += m.enviados
      t.contatosAlcancados += m.contatosAlcancados
      t.novosContatos += m.novosContatos
      t.respostas += m.respostas
      t.devolvidos += m.devolvidos
      t.descadastros += m.descadastros
      t.removidos += m.removidos
      t.falhas += m.falhas
      t.whatsapp += m.whatsapp
      somar(t.porEtapa, m.porEtapa)
      somar(t.porSegmento, m.porSegmento)
    }
    // Contatos diferentes no período inteiro (quem recebeu em dois meses conta uma vez)
    if (alcance) t.contatosAlcancados = alcance.filter(ms => ms.some(m => chaves.includes(m))).length
    return t
  }, [chaves, meses, alcance])

  // Origem dos contatos cadastrados no painel, no período
  const origem = useMemo(() => {
    const noPeriodo = (data: string | null) => Boolean(data && chaves.includes(data.slice(0, 7)))
    const lista = oportunidades.filter(o => noPeriodo(o.createdAt))
    const busca = lista.filter(o => o.fonte === FONTE_EMPRESA_POTENCIAL)
    return {
      busca: busca.length,
      buscaComEmail: busca.filter(o => o.email).length,
      vagas: lista.filter(o => o.fonte !== FONTE_EMPRESA_POTENCIAL && o.fonte !== FONTE_MANUAL).length,
      manual: lista.filter(o => o.fonte === FONTE_MANUAL).length,
      paraPlanilha: oportunidades.filter(o => noPeriodo(o.enviadaPlanilhaEm)).length,
      whatsapp: oportunidades.filter(o => noPeriodo(o.whatsappEnviadoEm)).length,
    }
  }, [oportunidades, chaves])

  const whatsapp = completo ? total.whatsapp : origem.whatsapp
  const porEtapa: [string, number][] = etapas.map(e => [e, total.porEtapa[e] ?? 0])
  const porSegmento = Object.entries(total.porSegmento).sort((a, b) => b[1] - a[1])
  const linhasMes = chaves.map(chave => [chave, meses[chave] ?? vazio()] as const)

  const resumo =
    total.enviados === 0 && whatsapp === 0
      ? `No ${nomePeriodo} não houve envios de prospecção registrados.`
      : `No ${nomePeriodo}, a prospecção enviou ${num(total.enviados)} e-mail(s) para ${num(total.contatosAlcancados)} contato(s) diferentes` +
        `${total.novosContatos ? `, dos quais ${num(total.novosContatos)} começaram a sequência no período (receberam o 1º e-mail)` : ''}. ` +
        `${total.respostas ? `${num(total.respostas)} contato(s) responderam (${pct(total.respostas, total.contatosAlcancados)} dos alcançados). ` : 'Nenhuma resposta foi detectada no período. '}` +
        `${whatsapp ? `Também foram enviadas ${num(whatsapp)} mensagem(ns) de WhatsApp. ` : ''}` +
        `${total.descadastros ? `${num(total.descadastros)} pessoa(s) pediram para não receber mais e-mails. ` : ''}` +
        `${total.devolvidos ? `${num(total.devolvidos)} e-mail(s) voltaram por endereço inexistente. ` : ''}` +
        `${porSegmento[0] ? `O segmento com mais envios foi ${porSegmento[0][0]} (${pct(porSegmento[0][1], total.enviados)}).` : ''}`

  function baixarCsv() {
    const cabecalho = [
      'Mês',
      'E-mails enviados',
      'Contatos alcançados',
      'Novos contatos (1º e-mail)',
      ...etapas.map(e => `E-mail: ${e}`),
      'Respostas',
      'Taxa de resposta',
      'E-mails devolvidos',
      'Descadastros',
      'Removidos pelo painel',
      'Falhas de envio',
      'WhatsApp enviados',
    ]
    const linha = (rotulo: string, m: Mes, zap: number) => [
      rotulo,
      m.enviados,
      m.contatosAlcancados,
      m.novosContatos,
      ...etapas.map(e => m.porEtapa[e] ?? 0),
      m.respostas,
      pct(m.respostas, m.contatosAlcancados),
      m.devolvidos,
      m.descadastros,
      m.removidos,
      m.falhas,
      zap,
    ]
    const linhas = linhasMes.map(([chave, m]) => linha(`${NOMES_MES[Number(chave.slice(5)) - 1]}/${chave.slice(0, 4)}`, m, completo ? m.whatsapp : 0))
    linhas.push(linha('TOTAL', total, whatsapp))
    linhas.push([])
    linhas.push(['Por segmento', 'E-mails enviados'])
    for (const [s, v] of porSegmento) linhas.push([s, v])
    linhas.push([])
    linhas.push(['Origem dos contatos (painel)', 'Quantidade'])
    linhas.push(['Empresas achadas pela busca automática', origem.busca])
    linhas.push(['Vagas cadastradas', origem.vagas])
    linhas.push(['E-mails digitados à mão', origem.manual])
    linhas.push(['Enviados do painel para a planilha', origem.paraPlanilha])
    linhas.push([])
    linhas.push(['Resumo', resumo])

    const csv = [cabecalho, ...linhas]
      .map(l => l.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';'))
      .join('\r\n')
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `relatorio-prospeccao-${periodo === 'mes' ? chaves[0] : periodo === 'semestre' ? `${ano}-${semestre}sem` : ano}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const seletor = 'rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm'

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <div className="inline-flex rounded-lg border border-gray-300 bg-white p-1">
          {(
            [
              ['mes', 'Mensal'],
              ['semestre', 'Semestral'],
              ['ano', 'Anual'],
            ] as const
          ).map(([valor, rotulo]) => (
            <button
              key={valor}
              type="button"
              onClick={() => setPeriodo(valor)}
              className={`rounded-md px-3 py-1.5 font-semibold text-sm ${periodo === valor ? 'bg-blue-800 text-white' : 'text-gray-700'}`}
            >
              {rotulo}
            </button>
          ))}
        </div>
        {periodo === 'mes' && (
          <select value={mes} onChange={e => setMes(Number(e.target.value))} aria-label="Mês" className={seletor}>
            {NOMES_MES.map((nome, i) => (
              <option key={nome} value={i + 1}>
                {nome.charAt(0).toUpperCase() + nome.slice(1)}
              </option>
            ))}
          </select>
        )}
        {periodo === 'semestre' && (
          <select value={semestre} onChange={e => setSemestre(Number(e.target.value))} aria-label="Semestre" className={seletor}>
            <option value={1}>1º semestre (jan–jun)</option>
            <option value={2}>2º semestre (jul–dez)</option>
          </select>
        )}
        <select value={ano} onChange={e => setAno(Number(e.target.value))} aria-label="Ano" className={seletor}>
          {anos.map(a => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <Button onClick={baixarCsv} className="bg-emerald-700 text-white hover:bg-emerald-800">
          <Download className="size-4" />
          Baixar planilha (Excel)
        </Button>
        <Button variant="outline" onClick={() => window.print()}>
          <Printer className="size-4" />
          Imprimir / salvar PDF
        </Button>
      </div>

      {!completo && (
        <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900 text-sm print:hidden">
          Por enquanto o relatório usa só os envios mais recentes que o painel recebe. Depois que o script atualizado for colado no Apps Script, ele
          passa a usar todo o histórico da planilha, incluindo as mensagens de WhatsApp.
        </p>
      )}

      <section className="mt-6 rounded-xl border border-blue-200 bg-white p-6">
        <p className="font-semibold text-blue-800 text-xs uppercase tracking-wide">Relatório de prospecção · Serviscon</p>
        <h2 className="mt-1 font-bold text-2xl text-gray-900">{nomePeriodo.charAt(0).toUpperCase() + nomePeriodo.slice(1)}</h2>
        <p className="mt-3 text-gray-700 leading-relaxed">{resumo}</p>
        <p className="mt-2 text-gray-500 text-xs">E-mails enviados de {remetente}. Gerado em {hoje.toLocaleString('pt-BR')}.</p>
      </section>

      <section className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Cartao valor={num(total.enviados)} rotulo="E-mails enviados" detalhe="Todos os e-mails da sequência que saíram" />
        <Cartao valor={num(total.contatosAlcancados)} rotulo="Contatos alcançados" detalhe="Endereços diferentes que receberam e-mail" />
        <Cartao valor={num(total.novosContatos)} rotulo="Novos contatos" detalhe="Começaram a sequência (1º e-mail)" />
        <Cartao valor={num(total.respostas)} rotulo="Respostas" detalhe={`Taxa de resposta: ${pct(total.respostas, total.contatosAlcancados)}`} />
        <Cartao valor={num(whatsapp)} rotulo="WhatsApp enviados" detalhe="Mensagens de prospecção pelo WhatsApp" />
        <Cartao valor={num(total.descadastros)} rotulo="Descadastros" detalhe="Pediram para não receber mais" />
        <Cartao valor={num(total.devolvidos)} rotulo="E-mails devolvidos" detalhe="Endereço inexistente ou caixa cheia" />
        <Cartao valor={num(total.falhas + total.removidos)} rotulo="Falhas e remoções" detalhe={`${num(total.falhas)} falha(s) · ${num(total.removidos)} removido(s)`} />
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-gray-200 bg-white p-5 print:break-inside-avoid">
          <h3 className="font-bold text-gray-900">Envios por tipo de e-mail</h3>
          <p className="mt-1 mb-4 text-gray-500 text-sm">Cada contato recebe até 4 e-mails diferentes, um de cada tipo.</p>
          <Barras dados={porEtapa} total={total.enviados} />
          <dl className="mt-4 space-y-1 text-gray-600 text-xs">
            {etapas.map(e => (
              <div key={e}>
                <dt className="inline font-semibold">{e}: </dt>
                <dd className="inline">{EXPLICA_ETAPA[e] ?? ''}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="rounded-xl border border-gray-200 bg-white p-5 print:break-inside-avoid">
          <h3 className="font-bold text-gray-900">Envios por segmento</h3>
          <p className="mt-1 mb-4 text-gray-500 text-sm">Segmento das empresas que receberam e-mail no período.</p>
          <Barras dados={porSegmento} total={total.enviados} />
        </section>

        <section className="rounded-xl border border-gray-200 bg-white p-5 print:break-inside-avoid">
          <h3 className="font-bold text-gray-900">Canais de contato</h3>
          <p className="mt-1 mb-4 text-gray-500 text-sm">Por onde a prospecção falou com as empresas.</p>
          <Barras
            dados={(
              [
                ['E-mail', total.enviados],
                ['WhatsApp', whatsapp],
              ] as [string, number][]
            ).filter(([, v]) => v > 0)}
            total={total.enviados + whatsapp}
          />
        </section>

        <section className="rounded-xl border border-gray-200 bg-white p-5 print:break-inside-avoid">
          <h3 className="font-bold text-gray-900">De onde vieram os contatos</h3>
          <p className="mt-1 mb-4 text-gray-500 text-sm">Contatos cadastrados no painel no período (os digitados direto na planilha não entram aqui).</p>
          <ul className="space-y-1.5 text-gray-700 text-sm">
            <li>
              <b className="tabular-nums">{num(origem.busca)}</b> empresa(s) achada(s) pela busca automática ({num(origem.buscaComEmail)} com e-mail)
            </li>
            <li>
              <b className="tabular-nums">{num(origem.vagas)}</b> empresa(s) com vaga aberta cadastrada(s)
            </li>
            <li>
              <b className="tabular-nums">{num(origem.manual)}</b> e-mail(s) digitado(s) à mão
            </li>
            <li>
              <b className="tabular-nums">{num(origem.paraPlanilha)}</b> contato(s) enviado(s) do painel para a planilha de envios
            </li>
          </ul>
        </section>
      </div>

      {periodo !== 'mes' && (
        <section className="mt-4 overflow-x-auto rounded-xl border border-gray-200 bg-white print:break-inside-avoid">
          <h3 className="px-5 pt-5 font-bold text-gray-900">Mês a mês</h3>
          <table className="mt-3 w-full min-w-[720px] text-left text-sm">
            <thead className="bg-gray-50 text-gray-600 text-xs uppercase">
              <tr>
                <th className="px-4 py-2">Mês</th>
                <th className="px-4 py-2 text-right">E-mails</th>
                <th className="px-4 py-2 text-right">Contatos</th>
                <th className="px-4 py-2 text-right">Novos</th>
                <th className="px-4 py-2 text-right">Respostas</th>
                <th className="px-4 py-2 text-right">WhatsApp</th>
                <th className="px-4 py-2 text-right">Descadastros</th>
                <th className="px-4 py-2 text-right">Devolvidos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 tabular-nums">
              {linhasMes.map(([chave, m]) => (
                <tr key={chave}>
                  <td className="px-4 py-2 capitalize">{NOMES_MES[Number(chave.slice(5)) - 1]}</td>
                  <td className="px-4 py-2 text-right">{num(m.enviados)}</td>
                  <td className="px-4 py-2 text-right">{num(m.contatosAlcancados)}</td>
                  <td className="px-4 py-2 text-right">{num(m.novosContatos)}</td>
                  <td className="px-4 py-2 text-right">{num(m.respostas)}</td>
                  <td className="px-4 py-2 text-right">{completo ? num(m.whatsapp) : '—'}</td>
                  <td className="px-4 py-2 text-right">{num(m.descadastros)}</td>
                  <td className="px-4 py-2 text-right">{num(m.devolvidos)}</td>
                </tr>
              ))}
              <tr className="bg-gray-50 font-bold">
                <td className="px-4 py-2">Total</td>
                <td className="px-4 py-2 text-right">{num(total.enviados)}</td>
                <td className="px-4 py-2 text-right">{num(total.contatosAlcancados)}</td>
                <td className="px-4 py-2 text-right">{num(total.novosContatos)}</td>
                <td className="px-4 py-2 text-right">{num(total.respostas)}</td>
                <td className="px-4 py-2 text-right">{num(whatsapp)}</td>
                <td className="px-4 py-2 text-right">{num(total.descadastros)}</td>
                <td className="px-4 py-2 text-right">{num(total.devolvidos)}</td>
              </tr>
            </tbody>
          </table>
          <p className="px-5 pt-2 pb-4 text-gray-500 text-xs">
            Em cada mês, "Contatos" conta as empresas que receberam e-mail naquele mês. No total, quem recebeu e-mail em mais de um mês conta uma vez só.
          </p>
        </section>
      )}

      <section className="mt-4 rounded-xl border border-gray-200 bg-white p-5 text-gray-600 text-sm print:break-inside-avoid">
        <h3 className="font-bold text-gray-900">Como ler este relatório</h3>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            <b>E-mails enviados</b>: todos os e-mails da sequência que saíram do comercial@ no período. Um mesmo contato pode receber até 4.
          </li>
          <li>
            <b>Contatos alcançados</b>: quantas empresas diferentes receberam pelo menos um e-mail.
          </li>
          <li>
            <b>Respostas</b>: contatos que responderam o e-mail; a sequência para sozinha para eles. A taxa é sobre os contatos alcançados.
          </li>
          <li>
            <b>Descadastros</b>: pediram para sair pelo link do rodapé. <b>Devolvidos</b>: o e-mail não existe ou não aceita mensagens.
          </li>
          <li>Os números vêm da planilha de prospecção (abas ENVIOS e WHATSAPP) e do painel, atualizados de hora em hora.</li>
        </ul>
      </section>
    </div>
  )
}
