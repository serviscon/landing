import { type NextRequest, NextResponse } from 'next/server'
import { verifyToken } from '@/lib/auth'
import { buscarEmpresasPotenciais } from '@/lib/buscar-empresas-potenciais'

/** Botão "Buscar empresas potenciais" do painel (apenas admin): completa a meta de e-mails do dia. */

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(request: NextRequest) {
  const token = request.cookies.get('admin_token')?.value
  if (!token || !verifyToken(token)) {
    return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  }
  try {
    return NextResponse.json(await buscarEmpresasPotenciais())
  } catch (error) {
    console.error('POST /api/prospeccao/empresas/buscar error:', error)
    return NextResponse.json({ error: 'Erro ao buscar empresas' }, { status: 500 })
  }
}
