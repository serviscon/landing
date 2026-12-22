'use client'

import { FileSpreadsheet, RotateCcw, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import type { Oportunidade } from '@/db/schema'
import { FONTE_EMPRESA_POTENCIAL, FONTE_MANUAL, STATUS_OPORTUNIDADE, type StatusOportunidade } from '@/lib/oportunidades'
import { AdicionarEmails } from './adicionar-emails'

const CORES: Partial<Record<StatusOportunidade, string>> = {
  nova: 'bg-slate-100 text-slate-700',
  aprovada: 'bg-blue-100 text-blue-800',
  na_planilha: 'bg-emerald-100 text-emerald-800',
  descartada: 'bg-red-100 text-red-700',
}

const FILTROS: { valor: StatusOportunidade | ''; rotulo: string }[] = [
  { valor: 'nova', rotulo: 'Novas' },
  { valor: 'aprovada', rotulo: 'Na fila da planilha' },
  { valor: 'na_planilha', rotulo: 'Na planilha' },
  { valor: 'descartada', rotulo: 'Sem e-mail / descartadas' },
  { valor: '', rotulo: 'Todas' },
]

// "2026-12-16 14:05:00" (UTC) -> "16/12/2026"
const dataBr = (valor: string) => `${valor.slice(8, 10)}/${valor.slice(5, 7)}/${valor.slice(0, 4)}`

export function EmpresasPotenciais({ onNaoAutenticado }: { onNaoAutenticado: () => void }) {
  const [lista, setLista] = useState<Oportunidade[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [filtro, setFiltro] = useState<StatusOportunidade | ''>('nova')
  const [buscando, setBuscando] = useState(false)
  const [adicionando, setAdicionando] = useState(false)
  const [ocupado, setOcupado] = useState<number | null>(null)
  const [aviso, setAviso] = useState('')

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro('')
    try {
      const response = await fetch('/api/prospeccao/oportunidades', { cache: 'no-store' })
      if (response.status === 401) return onNaoAutenticado()
      const dados = await response.json()
      if (!response.ok) throw new Error(dados.error ?? 'Erro ao carregar')
      setLista((dados.oportunidades as Oportunidade[]).filter(o => o.fonte === FONTE_EMPRESA_POTENCIAL || o.fonte === FONTE_MANUAL))
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Erro ao carregar')
    } finally {
      setCarregando(false)
    }
  }, [onNaoAutenticado])

  useEffect(() => {
    carregar()
  }, [carregar])

  async function buscar() {
    setBuscando(true)
    setAviso('')
    setErro('')
    try {
      const response = await fetch('/api/prospeccao/empresas/buscar', { method: 'POST' })
      if (response.status === 401) return onNaoAutenticado()
      const dados = await response.json()
      if (!response.ok) throw new Error(dados.error ?? 'Erro ao buscar')
      const faltou = dados.jaHoje + dados.novasComEmail < dados.meta
      setAviso(
        dados.jaHoje >= dados.meta
          ? `A meta de hoje já foi cumprida (${dados.jaHoje} de ${dados.meta} e-mails). Amanhã a busca roda sozinha de novo.`
          : `${dados.novasComEmail} empresa(s) nova(s) com e-mail (hoje: ${dados.jaHoje + dados.novasComEmail} de ${dados.meta}). ${dados.semEmailPublico} sem e-mail público no site${dados.semSite ? `, ${dados.semSite} sem site encontrado` : ''}.` +
            (faltou ? ` Faltam e-mails para a meta: clique de novo ou aguarde a busca de amanhã.` : '')
      )
      if (dados.novasComEmail > 0) setFiltro('nova')
      await carregar()
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Erro ao buscar')
    } finally {
      setBuscando(false)
    }
  }

  async function mudarStatus(o: Oportunidade, status: StatusOportunidade) {
    const response = await fetch(`/api/prospeccao/oportunidades/${o.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })
    if (response.status === 401) {
      onNaoAutenticado()
      return null
    }
    const dados = await response.json()
    if (!response.ok) throw new Error(dados.error ?? 'Erro ao atualizar')
    return dados as Oportunidade
  }

  async function mudar(o: Oportunidade, status: StatusOportunidade) {
    setOcupado(o.id)
    setErro('')
    try {
      const novo = await mudarStatus(o, status)
      if (novo) setLista(atual => atual.map(item => (item.id === o.id ? novo : item)))
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Erro ao atualizar')
    } finally {
      setOcupado(null)
    }
  }

  async function removerDaPlanilha(o: Oportunidade) {
    if (
      !confirm(
        `Remover ${o.empresa || o.email} (${o.email}) da planilha de prospecção?\n\nA linha sai da aba CONTATOS na próxima atualização da planilha e não recebe mais e-mails da sequência.`
      )
    )
      return
    setOcupado(o.id)
    setErro('')
    try {
      const response = await fetch('/api/prospeccao/remover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: o.email }),
      })
      if (response.status === 401) return onNaoAutenticado()
      const dados = await response.json()
      if (!response.ok) throw new Error(dados.error ?? 'Erro ao remover')
      setAviso(`${o.empresa || o.email} vai sair da aba CONTATOS na próxima atualização da planilha.`)
      await carregar()
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Erro ao remover')
    } finally {
      setOcupado(null)
    }
  }

  const novas = lista.filter(o => o.status === 'nova' && o.email)

  async function adicionarTodas() {
    setAdicionando(true)
    setErro('')
    let feitas = 0
    try {
      for (const o of novas) {
        const novo = await mudarStatus(o, 'aprovada')
        if (!novo) return
        feitas++
      }
      setAviso(`${feitas} contato(s) na fila da planilha de envios: entram na aba CONTATOS na próxima atualização da planilha.`)
      await carregar()
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Erro ao adicionar')
    } finally {
      setAdicionando(false)
    }
  }

  const contar = (status: StatusOportunidade | '') => lista.filter(o => !status || o.status === status).length
  const filtradas = lista.filter(o => !filtro || o.status === filtro)

  return (
    <div className="mt-4">
      <p className="text-gray-600 text-sm">
        Empresas de São Luís de qualquer ramo (shoppings, hospitais, escolas, hotéis, indústrias, condomínios…) que costumam precisar de
        limpeza, portaria, recepção, jardinagem ou manutenção. Todo dia a busca lê o site de algumas delas e traz até <b>5 com e-mail
        público</b>; ela roda sozinha de manhã e você também pode usar o botão. Confira as novas e use <b>Adicionar à planilha</b>: o
        contato entra na aba CONTATOS na próxima atualização da planilha e começa a sequência de e-mails.
      </p>

      <AdicionarEmails
        onNaoAutenticado={onNaoAutenticado}
        onAdicionados={async mensagem => {
          setAviso(mensagem)
          setFiltro('aprovada')
          await carregar()
        }}
      />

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
        <Button onClick={buscar} disabled={buscando} className="bg-emerald-700 text-white hover:bg-emerald-800">
          <Sparkles className="size-4" />
          {buscando ? 'Buscando empresas…' : 'Buscar empresas potenciais'}
        </Button>
        {novas.length > 0 && (
          <Button onClick={adicionarTodas} disabled={adicionando} className="bg-blue-800 text-white hover:bg-blue-900">
            <FileSpreadsheet className="size-4" />
            {adicionando ? 'Adicionando…' : `Adicionar à planilha todas (${novas.length})`}
          </Button>
        )}
      </div>

      {aviso && <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-900 text-sm">{aviso}</div>}
      {erro && <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-red-700 text-sm">{erro}</div>}

      <div className="mt-4 overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 text-gray-600 text-xs uppercase">
            <tr>
              <th className="px-4 py-3">Empresa</th>
              <th className="px-4 py-3">Ramo</th>
              <th className="px-4 py-3">E-mail</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Achada em</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {carregando ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                  Carregando…
                </td>
              </tr>
            ) : filtradas.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                  Nenhuma empresa aqui. Use <b>Buscar empresas potenciais</b>.
                </td>
              </tr>
            ) : (
              filtradas.map(o => (
                <tr key={o.id} className="border-gray-100 border-t align-top">
                  <td className="px-4 py-3 font-semibold text-gray-900">
                    {o.empresa || o.email}
                    {o.nome && <div className="font-normal text-gray-600 text-xs">{o.nome}</div>}
                    {o.link && (
                      <a href={o.link} target="_blank" rel="noreferrer" className="block font-normal text-blue-700 text-xs hover:underline">
                        {o.link.replace(/^https?:\/\//, '')}
                      </a>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-700">
                    {o.fonte === FONTE_MANUAL ? (o.segmento ?? 'Digitado por você') : o.cargo.replace(/^Empresa potencial · /, '')}
                    <div className="text-gray-500 text-xs">{[o.servico, o.fonte === FONTE_MANUAL ? 'cadastro manual' : ''].filter(Boolean).join(' · ')}</div>
                  </td>
                  <td className="px-4 py-3 text-gray-800">{o.email ?? <span className="text-gray-400">{o.observacao}</span>}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-1 font-semibold text-xs ${CORES[o.status as StatusOportunidade] ?? ''}`}>
                      {STATUS_OPORTUNIDADE[o.status as StatusOportunidade] ?? o.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{dataBr(o.createdAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      {o.status === 'nova' && o.email && (
                        <button
                          type="button"
                          disabled={ocupado === o.id}
                          onClick={() => mudar(o, 'aprovada')}
                          className="inline-flex items-center gap-1 rounded-md bg-blue-800 px-3 py-1.5 font-semibold text-white text-xs hover:bg-blue-900 disabled:opacity-50"
                        >
                          <FileSpreadsheet className="size-3.5" />
                          Adicionar à planilha
                        </button>
                      )}
                      {(o.status === 'nova' || o.status === 'aprovada') && (
                        <button
                          type="button"
                          disabled={ocupado === o.id}
                          onClick={() => mudar(o, 'descartada')}
                          className="rounded-md border border-gray-300 px-3 py-1.5 font-semibold text-gray-700 text-xs hover:bg-gray-50 disabled:opacity-50"
                        >
                          Descartar
                        </button>
                      )}
                      {o.status === 'na_planilha' && o.email && (
                        <button
                          type="button"
                          disabled={ocupado === o.id}
                          onClick={() => removerDaPlanilha(o)}
                          className="rounded-md border border-red-200 px-3 py-1.5 font-semibold text-red-600 text-xs hover:bg-red-50 disabled:opacity-50"
                        >
                          Remover da planilha
                        </button>
                      )}
                      {o.status === 'descartada' && o.email && (
                        <button
                          type="button"
                          disabled={ocupado === o.id}
                          onClick={() => mudar(o, 'nova')}
                          className="inline-flex items-center gap-1 rounded-md border border-gray-300 px-3 py-1.5 font-semibold text-gray-700 text-xs hover:bg-gray-50 disabled:opacity-50"
                        >
                          <RotateCcw className="size-3.5" />
                          Voltar para novas
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
