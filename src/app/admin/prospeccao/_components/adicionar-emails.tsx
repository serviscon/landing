'use client'

import { ChevronDown, Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { SEGMENTOS, SERVICOS } from '@/lib/oportunidades'

const campo =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/10'

type Contato = { email: string; empresa?: string; nome?: string }

const EMAIL = /[^\s@;,<>()"']+@[^\s@;,<>()"']+\.[^\s@;,<>()"']+/

/**
 * Uma linha por contato. Aceita só o e-mail ou a empresa (e o nome) junto, separados por
 * ponto e vírgula, vírgula ou tab: o formato de linhas copiadas de uma planilha.
 */
export function lerLinhas(texto: string): { contatos: Contato[]; semEmail: string[] } {
  const contatos: Contato[] = []
  const semEmail: string[] = []
  for (const linha of texto.split(/\r?\n/)) {
    const limpa = linha.trim()
    if (!limpa) continue
    const email = EMAIL.exec(limpa)?.[0]
    if (!email) {
      semEmail.push(limpa)
      continue
    }
    const outros = limpa
      .replace(email, '')
      .split(/[;\t,]/)
      .map(parte => parte.replace(/[<>]/g, '').trim())
      .filter(Boolean)
    contatos.push({ email, empresa: outros[0], nome: outros[1] })
  }
  return { contatos, semEmail }
}

type Resultado = { adicionados: number; repetidos: string[]; invalidos: string[]; descadastrados: string[] }

export function AdicionarEmails({
  onNaoAutenticado,
  onAdicionados,
}: {
  onNaoAutenticado: () => void
  onAdicionados: (mensagem: string) => Promise<void> | void
}) {
  const [aberto, setAberto] = useState(true)
  const [modo, setModo] = useState<'um' | 'varios'>('um')
  const [empresa, setEmpresa] = useState('')
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [frase, setFrase] = useState('')
  const [lista, setLista] = useState('')
  const [segmento, setSegmento] = useState('')
  const [servico, setServico] = useState('')
  const [cidade, setCidade] = useState('São Luís')
  const [observacao, setObservacao] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const [detalhe, setDetalhe] = useState('')

  const leitura = modo === 'varios' ? lerLinhas(lista) : null

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    setErro('')
    setDetalhe('')

    const comuns = { segmento, servico, cidade, observacao }
    const contatos =
      modo === 'um'
        ? [{ ...comuns, email, empresa, nome, frase }]
        : (leitura?.contatos ?? []).map(c => ({ ...comuns, ...c }))
    if (contatos.length === 0) {
      setErro(modo === 'um' ? 'Informe o e-mail.' : 'Nenhum e-mail encontrado na lista.')
      return
    }

    setEnviando(true)
    try {
      const response = await fetch('/api/prospeccao/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contatos }),
      })
      if (response.status === 401) return onNaoAutenticado()
      const dados = await response.json()
      if (!response.ok) throw new Error(dados.error ?? 'Erro ao adicionar')
      const r = dados as Resultado

      const partes: string[] = []
      if (r.repetidos.length) partes.push(`Repetido(s) ou já cadastrado(s), não adicionado(s) de novo: ${r.repetidos.join(', ')}.`)
      if (r.descadastrados.length) partes.push(`Pediram para não receber mais e-mails: ${r.descadastrados.join(', ')}.`)
      if (r.invalidos.length) partes.push(`E-mail(s) inválido(s): ${r.invalidos.join(', ')}.`)
      if (leitura?.semEmail.length) partes.push(`Linha(s) sem e-mail, ignorada(s): ${leitura.semEmail.length}.`)
      setDetalhe(partes.join(' '))

      if (r.adicionados > 0) {
        setEmail('')
        setEmpresa('')
        setNome('')
        setFrase('')
        setLista('')
        await onAdicionados(
          `${r.adicionados} e-mail(s) na fila da planilha: entram na aba CONTATOS na próxima atualização da planilha (de hora em hora) e o 1º e-mail sai em seguida.`
        )
      } else if (!partes.length) {
        setErro('Nenhum e-mail novo para adicionar.')
      }
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Erro ao adicionar')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <section className="mt-4 rounded-xl border border-blue-200 bg-white">
      <button
        type="button"
        onClick={() => setAberto(a => !a)}
        className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
        aria-expanded={aberto}
      >
        <span>
          <span className="block font-bold text-blue-950">Adicionar e-mails para prospectar</span>
          <span className="block text-gray-600 text-sm">Digite ou cole os e-mails que você mesma encontrou. Eles vão direto para a planilha de envios.</span>
        </span>
        <ChevronDown className={`size-5 shrink-0 text-gray-500 transition-transform ${aberto ? 'rotate-180' : ''}`} />
      </button>

      {aberto && (
        <form onSubmit={enviar} className="border-gray-100 border-t px-5 pt-4 pb-5">
          <div className="inline-flex rounded-lg border border-gray-300 bg-white p-1">
            {(
              [
                ['um', 'Um contato'],
                ['varios', 'Colar vários'],
              ] as const
            ).map(([valor, rotulo]) => (
              <button
                key={valor}
                type="button"
                onClick={() => setModo(valor)}
                className={`rounded-md px-3 py-1.5 font-semibold text-sm ${modo === valor ? 'bg-blue-800 text-white' : 'text-gray-700'}`}
              >
                {rotulo}
              </button>
            ))}
          </div>

          {modo === 'um' ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <label className="text-sm sm:col-span-1">
                <span className="mb-1 block font-semibold text-gray-700">E-mail *</span>
                <input type="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder="contato@empresa.com.br" className={campo} />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-semibold text-gray-700">Empresa</span>
                <input value={empresa} onChange={e => setEmpresa(e.target.value)} maxLength={200} placeholder="Condomínio Jardins" className={campo} />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-semibold text-gray-700">Nome do contato</span>
                <input value={nome} onChange={e => setNome(e.target.value)} maxLength={100} placeholder="Maria Souza" className={campo} />
              </label>
              <label className="text-sm sm:col-span-3">
                <span className="mb-1 block font-semibold text-gray-700">Frase personalizada (opcional, entra no 1º e-mail)</span>
                <input
                  value={frase}
                  onChange={e => setFrase(e.target.value)}
                  maxLength={500}
                  placeholder="Vi que o condomínio passou por uma reforma recente na área comum."
                  className={campo}
                />
              </label>
            </div>
          ) : (
            <div className="mt-4">
              <label className="text-sm">
                <span className="mb-1 block font-semibold text-gray-700">Um contato por linha *</span>
                <textarea
                  value={lista}
                  onChange={e => setLista(e.target.value)}
                  rows={6}
                  placeholder={'contato@empresa.com.br\nCondomínio Jardins; sindico@jardins.com\nClínica Vida; contato@clinicavida.com; Dr. Paulo'}
                  className={`${campo} font-mono`}
                />
              </label>
              <p className="mt-1 text-gray-500 text-xs">
                Pode ser só o e-mail, ou empresa e nome junto, separados por ponto e vírgula. Também dá para colar colunas copiadas de uma planilha.
                {leitura && (leitura.contatos.length > 0 || leitura.semEmail.length > 0) && (
                  <b className="ml-1 text-blue-800">
                    {leitura.contatos.length} e-mail(s) encontrado(s)
                    {leitura.semEmail.length > 0 ? `, ${leitura.semEmail.length} linha(s) sem e-mail` : ''}.
                  </b>
                )}
              </p>
            </div>
          )}

          <div className="mt-3 grid gap-3 sm:grid-cols-4">
            <label className="text-sm">
              <span className="mb-1 block font-semibold text-gray-700">Segmento</span>
              <select value={segmento} onChange={e => setSegmento(e.target.value)} className={campo}>
                <option value="">Não sei</option>
                {SEGMENTOS.map(s => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-semibold text-gray-700">Serviço de interesse</span>
              <select value={servico} onChange={e => setServico(e.target.value)} className={campo}>
                <option value="">Vários / não sei</option>
                {SERVICOS.map(s => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-semibold text-gray-700">Cidade</span>
              <input value={cidade} onChange={e => setCidade(e.target.value)} maxLength={100} className={campo} />
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-semibold text-gray-700">Observação (só interna)</span>
              <input value={observacao} onChange={e => setObservacao(e.target.value)} maxLength={1000} placeholder="Ex.: indicação do João" className={campo} />
            </label>
          </div>
          {modo === 'varios' && <p className="mt-1 text-gray-500 text-xs">Segmento, serviço, cidade e observação valem para todos os e-mails da lista.</p>}

          {erro && <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-red-700 text-sm">{erro}</div>}
          {detalhe && <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900 text-sm">{detalhe}</div>}

          <Button type="submit" disabled={enviando} className="mt-4 bg-blue-800 text-white hover:bg-blue-900">
            <Plus className="size-4" />
            {enviando ? 'Adicionando…' : modo === 'um' ? 'Adicionar à planilha' : `Adicionar à planilha (${leitura?.contatos.length ?? 0})`}
          </Button>
        </form>
      )}
    </section>
  )
}
