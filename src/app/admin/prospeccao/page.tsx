'use client'

import { ExternalLink, History, RefreshCw, Search, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { EmpresasPotenciais } from './_components/empresas-potenciais'
import { Oportunidades } from './_components/oportunidades'
import { Relatorio, type RelatorioPlanilha } from './_components/relatorio'

type Contato = {
  linha: number
  empresa: string
  nome: string
  email: string
  segmento: string
  cidade: string
  servico: string
  status: string
  enviados: number
  ultimo: string
  proximo: string
}

type Envio = {
  dataHora: string
  empresa: string
  nome: string
  email: string
  segmento: string
  etapa: string
  assunto: string
  resultado: string
}

type Painel = {
  geradoEm: string
  planilha: string
  remetente: string
  limiteDiario: number
  enviadosHoje: number
  totalSequencia: number
  totalEnvios: number
  totalEnviados: number
  contatos: Contato[]
  envios: Envio[]
  relatorio?: RelatorioPlanilha // totais por mês de todo o histórico (script atualizado)
  removendo?: string[] // e-mails que o painel mandou tirar e a planilha ainda não apagou
}

const CORES_STATUS: Record<string, string> = {
  'Aguardando 1º envio': 'bg-slate-100 text-slate-700',
  Ativa: 'bg-blue-100 text-blue-800',
  Pausada: 'bg-amber-100 text-amber-800',
  Respondeu: 'bg-emerald-100 text-emerald-800',
  Cliente: 'bg-emerald-600 text-white',
  Descadastrado: 'bg-red-100 text-red-700',
  Concluída: 'bg-violet-100 text-violet-800',
  'E-mail inválido': 'bg-red-100 text-red-700',
  Duplicado: 'bg-gray-100 text-gray-500',
}

function corDoResultado(resultado: string) {
  if (resultado === 'Enviado') return 'text-blue-800'
  if (resultado.startsWith('Respondeu')) return 'text-emerald-700'
  return 'text-red-600'
}

// "2026-12-14" -> "14/12/2026"
function dataBr(valor: string) {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor)
  return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : valor
}

function chave(texto: string) {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
}

function Indicador({ valor, rotulo, destaque }: { valor: string | number; rotulo: string; destaque?: boolean }) {
  return (
    <div className={`rounded-xl border p-4 ${destaque ? 'border-blue-200 bg-blue-50' : 'border-gray-200 bg-white'}`}>
      <div className="font-bold text-2xl text-blue-900">{valor}</div>
      <div className="mt-1 text-gray-600 text-sm">{rotulo}</div>
    </div>
  )
}

export default function AdminProspeccaoPage() {
  const router = useRouter()
  const [painel, setPainel] = useState<Painel | null>(null)
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [secao, setSecao] = useState<'planilha' | 'oportunidades' | 'empresas' | 'relatorio'>('planilha')
  const [aba, setAba] = useState<'contatos' | 'envios'>('contatos')
  const [busca, setBusca] = useState('')
  const [status, setStatus] = useState('')

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro('')
    try {
      const response = await fetch('/api/prospeccao', { cache: 'no-store' })
      if (response.status === 401) {
        router.push('/admin/login')
        return
      }
      const dados = await response.json()
      if (!response.ok) throw new Error(dados.error ?? 'Erro ao carregar')
      setPainel(dados)
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Erro ao carregar')
    } finally {
      setCarregando(false)
    }
  }, [router])

  useEffect(() => {
    carregar()
  }, [carregar])

  const irParaLogin = useCallback(() => router.push('/admin/login'), [router])

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    router.push('/admin/login')
  }

  const [removendo, setRemovendo] = useState<string | null>(null)

  async function remover(c: Contato) {
    const quem = c.empresa || c.nome || c.email
    if (
      !confirm(
        `Remover ${quem} (${c.email}) da planilha de prospecção?\n\nA linha sai da aba CONTATOS na próxima atualização da planilha e não recebe mais e-mails da sequência. O histórico de envios continua guardado.`
      )
    )
      return
    setRemovendo(c.email)
    try {
      const response = await fetch('/api/prospeccao/remover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: c.email }),
      })
      if (response.status === 401) return irParaLogin()
      const dados = await response.json()
      if (!response.ok) throw new Error(dados.error ?? 'Erro ao remover')
      setPainel(atual => (atual ? { ...atual, removendo: [...(atual.removendo ?? []), c.email.trim().toLowerCase()] } : atual))
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao remover')
    } finally {
      setRemovendo(null)
    }
  }

  function verEnvios(email: string) {
    setBusca(email)
    setAba('envios')
  }

  const contatos = painel?.contatos ?? []
  const envios = painel?.envios ?? []
  const contar = (valor: string) => contatos.filter(c => c.status === valor).length
  const termo = chave(busca.trim())

  const contatosFiltrados = contatos.filter(
    c =>
      (!status || c.status === status) &&
      (!termo || chave(`${c.empresa} ${c.nome} ${c.email} ${c.segmento} ${c.cidade}`).includes(termo))
  )
  const enviosFiltrados = envios.filter(
    e => !termo || chave(`${e.empresa} ${e.nome} ${e.email} ${e.assunto} ${e.resultado}`).includes(termo)
  )
  const statusExistentes = Object.keys(CORES_STATUS).filter(s => contar(s) > 0)

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-white">
      <header className="border-blue-100 border-b bg-white shadow-sm print:hidden">
        <div className="container mx-auto flex flex-wrap items-center justify-between gap-4 px-4 py-6">
          <div>
            <h1 className="font-bold text-2xl text-gray-900">Prospecção por e-mail</h1>
            <p className="text-gray-600">
              Empresas com vagas abertas, contatos da planilha de prospecção e cada e-mail enviado
              {painel && <span className="text-gray-400"> · atualizado em {painel.geradoEm}</span>}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={carregar} disabled={carregando}>
              <RefreshCw className={`size-4 ${carregando ? 'animate-spin' : ''}`} />
              Atualizar
            </Button>
            {painel?.planilha && (
              <a href={painel.planilha} target="_blank" rel="noreferrer">
                <Button className="bg-emerald-700 text-white hover:bg-emerald-800">
                  <ExternalLink className="size-4" />
                  Abrir planilha
                </Button>
              </a>
            )}
            <Link href="/admin/candidaturas">
              <Button variant="outline">Candidaturas</Button>
            </Link>
            <Link href="/admin/noticias">
              <Button variant="outline">Notícias</Button>
            </Link>
            <Button variant="outline" onClick={handleLogout} className="text-red-600 hover:bg-red-50">
              Sair
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-10">
        <nav className="mb-8 flex flex-wrap gap-x-6 border-gray-200 border-b print:hidden">
          {(
            [
              ['planilha', 'Planilha e envios'],
              ['oportunidades', 'Oportunidades (vagas)'],
              ['empresas', 'Prospecção de e-mail'],
              ['relatorio', 'Relatório'],
            ] as const
          ).map(([valor, rotulo]) => (
            <button
              key={valor}
              type="button"
              onClick={() => setSecao(valor)}
              className={`-mb-px border-b-2 px-1 pb-3 font-semibold ${secao === valor ? 'border-blue-800 text-blue-900' : 'border-transparent text-gray-500 hover:text-gray-800'}`}
            >
              {rotulo}
            </button>
          ))}
        </nav>

        {secao === 'oportunidades' ? (
          <Oportunidades onNaoAutenticado={irParaLogin} />
        ) : secao === 'empresas' ? (
          <EmpresasPotenciais onNaoAutenticado={irParaLogin} />
        ) : erro ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-red-700">{erro}</div>
        ) : !painel ? (
          <div className="space-y-4">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-24 animate-pulse rounded-lg bg-gray-200" />
            ))}
          </div>
        ) : secao === 'relatorio' ? (
          <Relatorio relatorio={painel.relatorio} envios={painel.envios} remetente={painel.remetente} onNaoAutenticado={irParaLogin} />
        ) : (
          <>
            <section className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
              <Indicador valor={contatos.length} rotulo="Contatos na planilha" />
              <Indicador valor={painel.totalEnviados} rotulo="E-mails enviados" destaque />
              <Indicador valor={`${painel.enviadosHoje}/${painel.limiteDiario}`} rotulo="Enviados hoje (limite)" />
              <Indicador valor={contar('Ativa')} rotulo="Em sequência" />
              <Indicador valor={contar('Aguardando 1º envio')} rotulo="Aguardando 1º envio" />
              <Indicador valor={contar('Respondeu') + contar('Cliente')} rotulo="Responderam" />
            </section>
            <p className="mt-3 text-gray-500 text-sm">
              Os e-mails saem de <b>{painel.remetente || 'conta da planilha'}</b> em dias úteis, às 9h, em uma sequência de{' '}
              {painel.totalSequencia} e-mails por contato. Para parar um contato, mude o STATUS dele na planilha. Este painel é
              atualizado pela planilha de hora em hora e após cada envio (ou pelo menu Prospecção → Atualizar painel do site).
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <div className="inline-flex rounded-lg border border-gray-300 bg-white p-1">
                <button
                  type="button"
                  onClick={() => setAba('contatos')}
                  className={`rounded-md px-4 py-1.5 font-semibold text-sm ${aba === 'contatos' ? 'bg-blue-800 text-white' : 'text-gray-700'}`}
                >
                  Contatos ({contatos.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAba('envios')}
                  className={`rounded-md px-4 py-1.5 font-semibold text-sm ${aba === 'envios' ? 'bg-blue-800 text-white' : 'text-gray-700'}`}
                >
                  Histórico de envios ({envios.length})
                </button>
              </div>
              <label className="relative">
                <Search className="-translate-y-1/2 absolute top-1/2 left-3 size-4 text-gray-400" />
                <input
                  value={busca}
                  onChange={e => setBusca(e.target.value)}
                  placeholder="Buscar empresa, nome ou e-mail"
                  aria-label="Buscar"
                  className="w-72 max-w-full rounded-lg border border-gray-300 bg-white py-2 pr-3 pl-9 text-sm"
                />
              </label>
              {aba === 'contatos' && (
                <select
                  value={status}
                  onChange={e => setStatus(e.target.value)}
                  aria-label="Filtrar por status"
                  className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Todos os status</option>
                  {statusExistentes.map(s => (
                    <option key={s} value={s}>
                      {s} ({contar(s)})
                    </option>
                  ))}
                </select>
              )}
              {busca && (
                <button type="button" onClick={() => setBusca('')} className="text-blue-700 text-sm hover:underline">
                  Limpar busca
                </button>
              )}
            </div>

            {aba === 'contatos' ? (
              contatosFiltrados.length === 0 ? (
                <div className="mt-4 rounded-lg border-2 border-gray-300 border-dashed bg-white p-12 text-center text-gray-600">
                  {contatos.length === 0 ? 'Nenhum contato na planilha ainda. Coloque os e-mails na aba CONTATOS.' : 'Nenhum contato com esses filtros.'}
                </div>
              ) : (
                <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
                  <table className="w-full min-w-[860px] text-left text-sm">
                    <thead className="bg-gray-50 text-gray-600 text-xs uppercase tracking-wide">
                      <tr>
                        <th className="px-4 py-3">Empresa / contato</th>
                        <th className="px-4 py-3">Segmento</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">E-mails</th>
                        <th className="px-4 py-3">Último envio</th>
                        <th className="px-4 py-3">Próximo</th>
                        <th className="px-4 py-3" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {contatosFiltrados.map(c => {
                        const saindo = (painel.removendo ?? []).includes(c.email.trim().toLowerCase())
                        return (
                        <tr key={c.linha} className={`align-top ${saindo ? 'opacity-50' : ''}`}>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-gray-900">{c.empresa || c.nome || '—'}</div>
                            <div className="text-gray-600">
                              {c.empresa && c.nome ? `${c.nome} · ` : ''}
                              {c.email}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-gray-700">
                            {c.segmento || '—'}
                            {c.cidade && <div className="text-gray-500 text-xs">{c.cidade}</div>}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-block rounded-full px-2.5 py-0.5 font-semibold text-xs ${saindo ? 'bg-gray-200 text-gray-700' : (CORES_STATUS[c.status] ?? 'bg-gray-100 text-gray-700')}`}>
                              {saindo ? 'Removendo da planilha…' : c.status}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-16 overflow-hidden rounded-full bg-gray-200">
                                <div
                                  className="h-full rounded-full bg-blue-700"
                                  style={{ width: `${Math.min(100, (c.enviados / painel.totalSequencia) * 100)}%` }}
                                />
                              </div>
                              <span className="text-gray-700">
                                {c.enviados}/{painel.totalSequencia}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-gray-700">{c.ultimo || '—'}</td>
                          <td className="px-4 py-3 text-gray-700">{c.status === 'Ativa' && c.proximo ? dataBr(c.proximo) : '—'}</td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex flex-col items-end gap-2">
                              {c.enviados > 0 && (
                                <button
                                  type="button"
                                  onClick={() => verEnvios(c.email)}
                                  className="inline-flex items-center gap-1 text-blue-700 text-xs hover:underline"
                                >
                                  <History className="size-3.5" />
                                  Ver envios
                                </button>
                              )}
                              {c.email && !saindo && (
                                <button
                                  type="button"
                                  onClick={() => remover(c)}
                                  disabled={removendo === c.email}
                                  className="inline-flex items-center gap-1 text-red-600 text-xs hover:underline disabled:opacity-50"
                                >
                                  <Trash2 className="size-3.5" />
                                  {removendo === c.email ? 'Removendo…' : 'Remover'}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )
            ) : enviosFiltrados.length === 0 ? (
              <div className="mt-4 rounded-lg border-2 border-gray-300 border-dashed bg-white p-12 text-center text-gray-600">
                {envios.length === 0 ? 'Nenhum e-mail enviado ainda.' : 'Nenhum envio encontrado para essa busca.'}
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
                <table className="w-full min-w-[860px] text-left text-sm">
                  <thead className="bg-gray-50 text-gray-600 text-xs uppercase tracking-wide">
                    <tr>
                      <th className="px-4 py-3">Data/hora</th>
                      <th className="px-4 py-3">Para</th>
                      <th className="px-4 py-3">E-mail nº</th>
                      <th className="px-4 py-3">Assunto</th>
                      <th className="px-4 py-3">Resultado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {enviosFiltrados.map((e, i) => (
                      <tr key={`${e.dataHora}-${e.email}-${i}`} className="align-top">
                        <td className="whitespace-nowrap px-4 py-3 text-gray-700">{e.dataHora}</td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-gray-900">{e.empresa || e.nome || '—'}</div>
                          <div className="text-gray-600">{e.email}</div>
                        </td>
                        <td className="px-4 py-3 text-gray-700">{e.etapa || '—'}</td>
                        <td className="px-4 py-3 text-gray-700">{e.assunto || '—'}</td>
                        <td className={`px-4 py-3 font-semibold ${corDoResultado(e.resultado)}`}>{e.resultado}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {aba === 'envios' && painel.totalEnvios > envios.length && (
              <p className="mt-3 text-gray-500 text-sm">
                Mostrando os {envios.length} registros mais recentes de {painel.totalEnvios}. O histórico completo está na aba ENVIOS da planilha.
              </p>
            )}
          </>
        )}
      </main>
    </div>
  )
}
