'use client'

import { CheckCircle2 } from 'lucide-react'
import { useState } from 'react'

// Pede um clique de confirmação: programas que abrem os links do e-mail sozinhos não descadastram ninguém
export function ConfirmarDescadastro({ email, token }: { email: string; token: string }) {
  const [estado, setEstado] = useState<'inicio' | 'enviando' | 'pronto' | 'erro'>('inicio')

  async function confirmar() {
    setEstado('enviando')
    try {
      const response = await fetch('/api/prospeccao/descadastro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, t: token }),
      })
      setEstado(response.ok ? 'pronto' : 'erro')
    } catch {
      setEstado('erro')
    }
  }

  if (estado === 'pronto') {
    return (
      <>
        <CheckCircle2 className="mx-auto mb-3 size-10 text-emerald-600" />
        <h1 className="font-bold text-2xl text-blue-950">Pronto!</h1>
        <p className="mt-3 text-slate-600">
          Você não vai mais receber nossos e-mails. Se precisar da Serviscon, é só falar com a gente pelo site.
        </p>
      </>
    )
  }

  return (
    <>
      <h1 className="font-bold text-2xl text-blue-950">Não quer mais receber nossos e-mails?</h1>
      <p className="mt-3 text-slate-600">
        Confirme abaixo e o endereço <b className="break-all text-slate-800">{email}</b> sai da nossa lista.
      </p>
      {estado === 'erro' && (
        <p className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-red-700 text-sm" role="alert">
          Não foi possível registrar agora. Tente novamente em instantes.
        </p>
      )}
      <button
        type="button"
        onClick={confirmar}
        disabled={estado === 'enviando'}
        className="mt-6 w-full rounded-md bg-blue-900 px-6 py-3 font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
      >
        {estado === 'enviando' ? 'Confirmando…' : 'Confirmar descadastro'}
      </button>
    </>
  )
}
