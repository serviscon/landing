'use client'

import { Copy, ExternalLink, FileSpreadsheet, MessageCircle, Pencil, Plus, RotateCcw, Search, Sparkles, X } from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import type { Oportunidade } from '@/db/schema'
import { FONTE_EMPRESA_POTENCIAL, FONTE_MANUAL, FONTES, linkWhatsapp, mensagemWhatsapp, ORIGENS_EMAIL, SEGMENTOS, SERVICOS, STATUS_OPORTUNIDADE, type StatusOportunidade } from '@/lib/oportunidades'

type Formulario = {
  empresa: string
  cargo: string
  fonte: string
  link: string
  cidade: string
  segmento: string
  servico: string
  email: string
  emailOrigem: string
  whatsapp: string
  observacao: string
}

const VAZIO: Formulario = {
  empresa: '',
  cargo: '',
  fonte: '',
  link: '',
  cidade: 'São Luís',
  segmento: '',
  servico: '',
  email: '',
  emailOrigem: '',
  whatsapp: '',
  observacao: '',
}

const CORES: Record<StatusOportunidade, string> = {
  nova: 'bg-slate-100 text-slate-700',
  aprovada: 'bg-blue-100 text-blue-800',
  na_planilha: 'bg-emerald-100 text-emerald-800',
  descartada: 'bg-red-100 text-red-700',
  whatsapp_enviado: 'bg-green-100 text-green-800',
  whatsapp_na_planilha: 'bg-green-100 text-green-800',
}

// "WhatsApp enviado" reúne os que aguardam a planilha e os que já estão na aba WHATSAPP
const casaComFiltro = (status: string, filtro: StatusOportunidade | '') =>
  !filtro || status === filtro || (filtro === 'whatsapp_enviado' && status === 'whatsapp_na_planilha')

const FILTROS: { valor: StatusOportunidade | ''; rotulo: string }[] = [
  { valor: 'nova', rotulo: 'Novas' },
  { valor: 'aprovada', rotulo: 'Na fila da planilha' },
  { valor: 'na_planilha', rotulo: 'Na planilha' },
  { valor: 'whatsapp_enviado', rotulo: 'WhatsApp enviado' },
  { valor: 'descartada', rotulo: 'Descartadas' },
  { valor: '', rotulo: 'Todas' },
]

function chave(texto: string) {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
}

function paraFormulario(o: Oportunidade): Formulario {
  return {
    empresa: o.empresa,
    cargo: o.cargo,
    fonte: o.fonte,
    link: o.link ?? '',
    cidade: o.cidade ?? '',
    segmento: o.segmento ?? '',
    servico: o.servico ?? '',
    email: o.email ?? '',
    emailOrigem: o.emailOrigem ?? '',
    whatsapp: o.whatsapp ?? '',
    observacao: o.observacao ?? '',
  }
}

// "2026-12-16 14:05:00" -> "16/12/2026"
function dataBr(valor: string) {
  const partes = /^(\d{4})-(\d{2})-(\d{2})/.exec(valor)
  return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : valor
}

function formatarWhatsapp(numero: string) {
  const local = numero.replace(/^55/, '')
  return local.length === 11 ? `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}` : `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`
}

function ContatoWhatsapp({ o, ocupado, onMarcarEnviado }: { o: Oportunidade; ocupado: boolean; onMarcarEnviado: () => void }) {
  const [copiado, setCopiado] = useState(false)
  const mensagem = mensagemWhatsapp(o)
  const numero = o.whatsapp ?? ''

  async function copiar() {
    try {
      await navigator.clipboard.writeText(mensagem)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    } catch {
      // sem permissão para copiar: o texto continua visível para selecionar
    }
  }

  return (
    <div className="min-w-64 max-w-sm">
      <div className="font-medium text-gray-800">WhatsApp {formatarWhatsapp(numero)}</div>
      <div className="text-gray-500 text-xs">Sem e-mail: contato pelo WhatsApp</div>
      <p className="mt-2 whitespace-pre-line rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-emerald-900 text-xs">{mensagem}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <a
          href={linkWhatsapp(numero, mensagem)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-3 py-1.5 font-semibold text-white text-xs hover:bg-emerald-800"
        >
          <MessageCircle className="size-3.5" />
          Abrir no WhatsApp
        </a>
        <button type="button" onClick={copiar} className="inline-flex items-center gap-1 rounded-md border border-gray-300 px-3 py-1.5 font-semibold text-gray-700 text-xs hover:bg-gray-50">
          <Copy className="size-3.5" />
          {copiado ? 'Copiado!' : 'Copiar mensagem'}
        </button>
        {o.status === 'nova' && (
          <button
            type="button"
            onClick={onMarcarEnviado}
            disabled={ocupado}
            title="Registra o envio na aba WHATSAPP da planilha"
            className="inline-flex items-center gap-1 rounded-md border border-emerald-700 px-3 py-1.5 font-semibold text-emerald-800 text-xs hover:bg-emerald-50 disabled:opacity-50"
          >
            <FileSpreadsheet className="size-3.5" />
            Marcar como enviado
          </button>
        )}
      </div>
      {(o.status === 'whatsapp_enviado' || o.status === 'whatsapp_na_planilha') && (
        <div className="mt-2 text-green-800 text-xs">
          Enviado pelo WhatsApp{o.whatsappEnviadoEm ? ` em ${o.whatsappEnviadoEm.slice(8, 10)}/${o.whatsappEnviadoEm.slice(5, 7)}/${o.whatsappEnviadoEm.slice(0, 4)}` : ''}
          {o.status === 'whatsapp_na_planilha' ? ' · já está na aba WHATSAPP' : ' · entra na aba WHATSAPP na próxima atualização da planilha'}
        </div>
      )}
    </div>
  )
}

function Campo({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-gray-700 text-sm">
      <span className="font-semibold">{rotulo}</span>
      {children}
    </label>
  )
}

const ESTILO_CAMPO = 'rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm'

export function Oportunidades({ onNaoAutenticado }: { onNaoAutenticado: () => void }) {
  const [lista, setLista] = useState<Oportunidade[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [filtro, setFiltro] = useState<StatusOportunidade | ''>('nova')
  const [busca, setBusca] = useState('')
  const [formAberto, setFormAberto] = useState(false)
  const [editando, setEditando] = useState<number | null>(null)
  const [form, setForm] = useState<Formulario>(VAZIO)
  const [salvando, setSalvando] = useState(false)
  const [erroForm, setErroForm] = useState('')
  const [ocupado, setOcupado] = useState<number | null>(null)
  const [buscando, setBuscando] = useState(false)
  const [adicionando, setAdicionando] = useState(false)
  const [resultadoBusca, setResultadoBusca] = useState('')

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro('')
    try {
      const response = await fetch('/api/prospeccao/oportunidades', { cache: 'no-store' })
      if (response.status === 401) return onNaoAutenticado()
      const dados = await response.json()
      if (!response.ok) throw new Error(dados.error ?? 'Erro ao carregar')
      setLista((dados.oportunidades as Oportunidade[]).filter(o => o.fonte !== FONTE_EMPRESA_POTENCIAL && o.fonte !== FONTE_MANUAL)) // empresas potenciais e e-mails digitados têm aba própria
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Erro ao carregar')
    } finally {
      setCarregando(false)
    }
  }, [onNaoAutenticado])

  useEffect(() => {
    carregar()
  }, [carregar])

  async function buscarVagas() {
    setBuscando(true)
    setResultadoBusca('')
    setErro('')
    try {
      const response = await fetch('/api/prospeccao/oportunidades/buscar', { method: 'POST' })
      if (response.status === 401) return onNaoAutenticado()
      const dados = await response.json()
      if (!response.ok) throw new Error(dados.error ?? 'Erro ao buscar')
      const falhas = dados.erros?.length ? ` ${dados.erros.length} consulta(s) falharam.` : ''
      const total = dados.empresasComEmail + dados.empresasSoWhatsapp + dados.empresasSemContato
      const pendentes = dados.buscasComFalha + dados.aguardando
      const emails =
        total + dados.buscasComFalha > 0
          ? ` Contato: e-mail achado para ${dados.empresasComEmail} empresa(s), só WhatsApp para ${dados.empresasSoWhatsapp}, nenhum para ${dados.empresasSemContato}${pendentes ? `; ${pendentes} ficaram para a próxima busca` : ''}.`
          : ''
      setResultadoBusca(
        (dados.novas > 0
          ? `${dados.novas} vaga(s) nova(s) em Novas. ${dados.jaCadastradas} já estavam no painel.`
          : `Nenhuma vaga nova: ${dados.encontradas} encontrada(s), todas já estavam no painel.`) +
          emails +
          falhas
      )
      if (dados.novas > 0) setFiltro('nova')
      await carregar()
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Erro ao buscar')
    } finally {
      setBuscando(false)
    }
  }

  function abrirNova() {
    setEditando(null)
    setForm(VAZIO)
    setErroForm('')
    setFormAberto(true)
  }

  function abrirEdicao(o: Oportunidade) {
    setEditando(o.id)
    setForm(paraFormulario(o))
    setErroForm('')
    setFormAberto(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function fecharForm() {
    setFormAberto(false)
    setEditando(null)
    setErroForm('')
  }

  function atualizarNaLista(o: Oportunidade) {
    setLista(atual => atual.map(item => (item.id === o.id ? o : item)))
  }

  async function salvar(event: FormEvent) {
    event.preventDefault()
    setSalvando(true)
    setErroForm('')
    try {
      const response = await fetch(editando ? `/api/prospeccao/oportunidades/${editando}` : '/api/prospeccao/oportunidades', {
        method: editando ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      if (response.status === 401) return onNaoAutenticado()
      const dados = await response.json()
      if (!response.ok) throw new Error(dados.error ?? 'Erro ao salvar')
      if (editando) {
        atualizarNaLista(dados)
        fecharForm()
      } else {
        setLista(atual => [dados, ...atual])
        // Mantém fonte, cidade e origem para cadastrar a próxima da mesma busca mais rápido
        setForm({ ...VAZIO, fonte: form.fonte, cidade: form.cidade })
        setFiltro('nova')
      }
    } catch (error) {
      setErroForm(error instanceof Error ? error.message : 'Erro ao salvar')
    } finally {
      setSalvando(false)
    }
  }

  async function mudarStatus(o: Oportunidade, status: StatusOportunidade) {
    setOcupado(o.id)
    setErro('')
    try {
      const response = await fetch(`/api/prospeccao/oportunidades/${o.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      if (response.status === 401) return onNaoAutenticado()
      const dados = await response.json()
      if (!response.ok) throw new Error(dados.error ?? 'Erro ao atualizar')
      atualizarNaLista(dados)
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Erro ao atualizar')
    } finally {
      setOcupado(null)
    }
  }

  const novasComEmail = lista.filter(o => o.status === 'nova' && o.email)

  async function adicionarTodas() {
    setAdicionando(true)
    setResultadoBusca('')
    setErro('')
    let feitas = 0
    const falhas: string[] = []
    try {
      for (const o of novasComEmail) {
        const response = await fetch(`/api/prospeccao/oportunidades/${o.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'aprovada' }),
        })
        if (response.status === 401) return onNaoAutenticado()
        if (response.ok) feitas++
        else falhas.push(o.empresa)
      }
      setResultadoBusca(
        `${feitas} contato(s) na fila da planilha de envios: entram na aba CONTATOS na próxima atualização da planilha.` +
          (falhas.length ? ` Não foi possível adicionar: ${falhas.join(', ')}.` : '')
      )
      await carregar()
    } finally {
      setAdicionando(false)
    }
  }

  const contar = (status: StatusOportunidade | '') => lista.filter(o => casaComFiltro(o.status, status)).length
  const termo = chave(busca.trim())
  const filtradas = lista.filter(
    o =>
      casaComFiltro(o.status, filtro) &&
      (!termo || chave(`${o.empresa} ${o.cargo} ${o.email ?? ''} ${o.whatsapp ?? ''} ${o.fonte} ${o.cidade ?? ''}`).includes(termo))
  )
  const campo = (nome: keyof Formulario) => ({
    value: form[nome],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm(atual => ({ ...atual, [nome]: e.target.value })),
  })

  return (
    <div className="mt-4">
      <p className="text-gray-600 text-sm">
        Empresas que anunciaram vagas para funções que a Serviscon terceiriza. O botão <b>Buscar novas vagas</b> procura sozinho no
        Gupy e no Vagas.com.br (São Luís); LinkedIn e Instagram você cadastra pelo botão <b>Nova oportunidade</b>.
        Quando a empresa tem e-mail, use <b>Adicionar à planilha de envios</b> (ou o botão que adiciona todas de uma vez): o
        contato entra na aba CONTATOS na próxima atualização da planilha (de hora em hora) e começa a sequência de e-mails no
        envio seguinte. Sem e-mail, contate pelo WhatsApp e clique em <b>Marcar como enviado</b>: o envio vai para a aba WHATSAPP da planilha.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <div className="inline-flex flex-wrap rounded-lg border border-gray-300 bg-white p-1">
          {FILTROS.map(f => (
            <button
              key={f.rotulo}
              type="button"
              onClick={() => setFiltro(f.valor)}
              className={`rounded-md px-3 py-1.5 font-semibold text-sm ${filtro === f.valor ? 'bg-blue-800 text-white' : 'text-gray-700'}`}
            >
              {f.rotulo} ({contar(f.valor)})
            </button>
          ))}
        </div>
        <label className="relative">
          <Search className="-translate-y-1/2 absolute top-1/2 left-3 size-4 text-gray-400" />
          <input
            value={busca}
            onChange={e => setBusca(e.target.value)}
            placeholder="Buscar empresa, vaga ou e-mail"
            aria-label="Buscar oportunidade"
            className="w-72 max-w-full rounded-lg border border-gray-300 bg-white py-2 pr-3 pl-9 text-sm"
          />
        </label>
        <Button onClick={buscarVagas} disabled={buscando} className="bg-emerald-700 text-white hover:bg-emerald-800">
          <Sparkles className="size-4" />
          {buscando ? 'Buscando vagas…' : 'Buscar novas vagas'}
        </Button>
        {novasComEmail.length > 0 && (
          <Button onClick={adicionarTodas} disabled={adicionando} className="bg-blue-800 text-white hover:bg-blue-900">
            <FileSpreadsheet className="size-4" />
            {adicionando ? 'Adicionando…' : `Adicionar à planilha todas com e-mail (${novasComEmail.length})`}
          </Button>
        )}
        {!formAberto && (
          <Button onClick={abrirNova} className="bg-blue-800 text-white hover:bg-blue-900">
            <Plus className="size-4" />
            Nova oportunidade
          </Button>
        )}
      </div>

      {formAberto && (
        <form onSubmit={salvar} className="mt-4 rounded-xl border border-blue-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-gray-900 text-lg">{editando ? 'Editar oportunidade' : 'Nova oportunidade'}</h2>
            <button type="button" onClick={fecharForm} aria-label="Fechar" className="text-gray-500 hover:text-gray-800">
              <X className="size-5" />
            </button>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <Campo rotulo="Empresa *">
              <input {...campo('empresa')} required maxLength={200} className={ESTILO_CAMPO} />
            </Campo>
            <Campo rotulo="Vaga anunciada *">
              <input {...campo('cargo')} required maxLength={200} placeholder="Ex.: Porteiro, Auxiliar de limpeza" className={ESTILO_CAMPO} />
            </Campo>
            <Campo rotulo="Onde foi encontrada *">
              <select {...campo('fonte')} required className={ESTILO_CAMPO}>
                <option value="">Escolha</option>
                {FONTES.map(f => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </Campo>
            <Campo rotulo="Link da vaga">
              <input {...campo('link')} type="url" maxLength={1000} placeholder="https://" className={ESTILO_CAMPO} />
            </Campo>
            <Campo rotulo="Cidade">
              <input {...campo('cidade')} maxLength={100} className={ESTILO_CAMPO} />
            </Campo>
            <Campo rotulo="Segmento">
              <select {...campo('segmento')} className={ESTILO_CAMPO}>
                <option value="">—</option>
                {SEGMENTOS.map(s => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Campo>
            <Campo rotulo="Serviço da Serviscon">
              <select {...campo('servico')} className={ESTILO_CAMPO}>
                <option value="">—</option>
                {SERVICOS.map(s => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Campo>
            <Campo rotulo="E-mail da empresa">
              <input {...campo('email')} type="email" maxLength={200} className={ESTILO_CAMPO} />
            </Campo>
            <Campo rotulo="WhatsApp (se não houver e-mail)">
              <input {...campo('whatsapp')} type="tel" placeholder="(98) 99999-0000" maxLength={20} className={ESTILO_CAMPO} />
            </Campo>
            <Campo rotulo="Onde achou o e-mail">
              <select {...campo('emailOrigem')} className={ESTILO_CAMPO}>
                <option value="">—</option>
                {ORIGENS_EMAIL.map(s => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Campo>
            <div className="md:col-span-2 lg:col-span-3">
              <Campo rotulo="Observação">
                <textarea {...campo('observacao')} rows={2} maxLength={1000} className={ESTILO_CAMPO} />
              </Campo>
            </div>
          </div>
          {erroForm && <p className="mt-3 text-red-600 text-sm">{erroForm}</p>}
          <div className="mt-4 flex gap-3">
            <Button type="submit" disabled={salvando} className="bg-blue-800 text-white hover:bg-blue-900">
              {salvando ? 'Salvando…' : editando ? 'Salvar alterações' : 'Cadastrar'}
            </Button>
            <Button type="button" variant="outline" onClick={fecharForm}>
              {editando ? 'Cancelar' : 'Fechar'}
            </Button>
          </div>
        </form>
      )}

      {resultadoBusca && (
        <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-emerald-800 text-sm">{resultadoBusca}</div>
      )}
      {erro && <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700 text-sm">{erro}</div>}

      {carregando ? (
        <div className="mt-4 space-y-3">
          {[1, 2, 3].map(i => (
            <div key={i} className="h-16 animate-pulse rounded-lg bg-gray-200" />
          ))}
        </div>
      ) : filtradas.length === 0 ? (
        <div className="mt-4 rounded-lg border-2 border-gray-300 border-dashed bg-white p-12 text-center text-gray-600">
          {lista.length === 0 ? 'Nenhuma oportunidade cadastrada ainda.' : 'Nenhuma oportunidade com esses filtros.'}
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-gray-50 text-gray-600 text-xs uppercase tracking-wide">
              <tr>
                <th className="px-4 py-3">Empresa / vaga</th>
                <th className="px-4 py-3">Fonte</th>
                <th className="px-4 py-3">E-mail</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Cadastro</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtradas.map(o => {
                const status = o.status as StatusOportunidade
                const travada = status === 'na_planilha' || status === 'whatsapp_na_planilha'
                return (
                  <tr key={o.id} className="align-top">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-gray-900">{o.empresa}</div>
                      <div className="text-gray-600">
                        {o.cargo}
                        {o.cidade && <span className="text-gray-400"> · {o.cidade}</span>}
                      </div>
                      {(o.segmento || o.servico) && (
                        <div className="text-gray-500 text-xs">{[o.segmento, o.servico].filter(Boolean).join(' · ')}</div>
                      )}
                      {o.observacao && <div className="mt-1 text-gray-500 text-xs">{o.observacao}</div>}
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {o.link ? (
                        <a href={o.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-700 hover:underline">
                          {o.fonte}
                          <ExternalLink className="size-3.5" />
                        </a>
                      ) : (
                        o.fonte
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {o.email ? (
                        <>
                          <div className="text-gray-800">{o.email}</div>
                          {o.emailOrigem && <div className="text-gray-500 text-xs">{o.emailOrigem}</div>}
                        </>
                      ) : o.whatsapp ? (
                        <ContatoWhatsapp o={o} ocupado={ocupado === o.id} onMarcarEnviado={() => mudarStatus(o, 'whatsapp_enviado')} />
                      ) : (
                        <span className="text-amber-700 text-xs">Falta o e-mail</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-block rounded-full px-2.5 py-0.5 font-semibold text-xs ${CORES[status] ?? 'bg-gray-100 text-gray-700'}`}>
                        {STATUS_OPORTUNIDADE[status] ?? o.status}
                      </span>
                      {o.enviadaPlanilhaEm && <div className="mt-1 text-gray-500 text-xs">em {dataBr(o.enviadaPlanilhaEm)}</div>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-gray-700">{dataBr(o.createdAt)}</td>
                    <td className="px-4 py-3">
                      {!travada && (
                        <div className="flex flex-wrap justify-end gap-2">
                          {status === 'nova' && (
                            <Button
                              size="sm"
                              onClick={() => mudarStatus(o, 'aprovada')}
                              disabled={ocupado === o.id || !o.email}
                              title={o.email ? 'Colocar este contato na planilha de envios' : 'Preencha o e-mail para adicionar à planilha'}
                              className="bg-emerald-700 text-white hover:bg-emerald-800"
                            >
                              <FileSpreadsheet className="size-4" />
                              Adicionar à planilha
                            </Button>
                          )}
                          {status !== 'nova' && (
                            <Button size="sm" variant="outline" onClick={() => mudarStatus(o, 'nova')} disabled={ocupado === o.id}>
                              <RotateCcw className="size-4" />
                              {status === 'aprovada' ? 'Tirar da fila' : status === 'whatsapp_enviado' ? 'Desfazer envio' : 'Restaurar'}
                            </Button>
                          )}
                          <Button size="sm" variant="outline" onClick={() => abrirEdicao(o)} disabled={ocupado === o.id}>
                            <Pencil className="size-4" />
                            Editar
                          </Button>
                          {status === 'nova' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => mudarStatus(o, 'descartada')}
                              disabled={ocupado === o.id}
                              className="text-red-600 hover:bg-red-50"
                            >
                              <X className="size-4" />
                              Descartar
                            </Button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
