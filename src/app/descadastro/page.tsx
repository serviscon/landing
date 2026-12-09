import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { segredoProspeccao, tokenValido } from '@/lib/prospeccao'
import { ConfirmarDescadastro } from './confirmar'

export const metadata: Metadata = {
  title: 'Descadastro | Serviscon',
  robots: { index: false, follow: false },
}

type Props = { searchParams: Promise<{ email?: string; t?: string }> }

export default async function DescadastroPage({ searchParams }: Props) {
  const { email = '', t = '' } = await searchParams
  const segredo = segredoProspeccao()
  const valido = Boolean(segredo && tokenValido(email, t, segredo))

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-blue-900 via-blue-800 to-blue-600 px-4 py-16">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-xl">
        <div className="mx-auto mb-6 w-fit rounded-xl bg-blue-900 px-5 py-3">
          <Image src="/serviscon-logo.png" alt="Serviscon" width={140} height={40} priority />
        </div>
        {valido ? (
          <ConfirmarDescadastro email={email} token={t} />
        ) : (
          <>
            <h1 className="font-bold text-2xl text-blue-950">Link inválido</h1>
            <p className="mt-3 text-slate-600">
              Não foi possível confirmar este pedido. Se quiser, responda a qualquer e-mail nosso pedindo o descadastro.
            </p>
          </>
        )}
        <Link href="/" className="mt-6 inline-block text-blue-700 text-sm hover:underline">
          landing.serviscon.com.br
        </Link>
      </div>
    </main>
  )
}
