/**
 * Busca diária de empresas potenciais: sorteia categorias do guia Telelistas (empresas de São Luís de
 * qualquer ramo), lê o site de cada empresa nova e cadastra como "nova" as que publicam e-mail de
 * contato, até a meta do dia. As que não têm site ou e-mail público entram como "descartada" para
 * não serem consultadas de novo.
 */

import { eq } from 'drizzle-orm'
import { database, prospeccaoOportunidadesTable } from '@/db'
import { acharContatoDaEmpresa, nucleoDoNome } from '@/lib/email-da-empresa'
import { FONTE_EMPRESA_POTENCIAL } from '@/lib/oportunidades'
import { CATEGORIAS, type CategoriaDoGuia, lerEmpresaDoGuia, listarCategoria } from '@/lib/telelistas'

export const META_DIARIA = 5
const ORCAMENTO_MS = 40000
const LIMITE_POR_EMPRESA_MS = 15000
const EM_PARALELO = 6
const MAX_CATEGORIAS = 8

export type ResultadoBuscaEmpresas = {
  meta: number
  jaHoje: number
  novasComEmail: number
  semEmailPublico: number
  semSite: number
  novas: { empresa: string; email: string }[]
}

const momento = () => new Date().toISOString().replace('T', ' ').slice(0, 19)

/** Dia de hoje no horário de São Luís ("AAAA-MM-DD") */
const diaDeHoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date())

function embaralhar<T>(itens: T[]) {
  const copia = [...itens]
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copia[i], copia[j]] = [copia[j], copia[i]]
  }
  return copia
}

export async function buscarEmpresasPotenciais(): Promise<ResultadoBuscaEmpresas> {
  const existentes = await database
    .select({ empresa: prospeccaoOportunidadesTable.empresa, fonte: prospeccaoOportunidadesTable.fonte, email: prospeccaoOportunidadesTable.email, link: prospeccaoOportunidadesTable.link, createdAt: prospeccaoOportunidadesTable.createdAt })
    .from(prospeccaoOportunidadesTable)
    .all()

  // created_at é UTC; a meta conta o dia no horário local (UTC-3)
  const inicioDoDia = Date.parse(`${diaDeHoje()}T03:00:00Z`)
  const jaHoje = existentes.filter(e => e.fonte === FONTE_EMPRESA_POTENCIAL && e.email && Date.parse(`${e.createdAt.replace(' ', 'T')}Z`) >= inicioDoDia).length
  const resultado: ResultadoBuscaEmpresas = { meta: META_DIARIA, jaHoje, novasComEmail: 0, semEmailPublico: 0, semSite: 0, novas: [] }

  const conhecidas = new Set(existentes.map(e => nucleoDoNome(e.empresa)))
  // a mesma rede (Inlab, Bob's…) aparece com várias unidades: conta um site uma vez só
  const sitesConhecidos = new Set(existentes.map(e => e.link).filter((l): l is string => Boolean(l && /^https?:\/\//.test(l))).map(l => new URL(l).origin))
  const vistas = new Set<string>()
  let faltam = META_DIARIA - jaHoje
  const inicio = Date.now()
  const noPrazo = () => Date.now() - inicio < ORCAMENTO_MS

  async function cadastrar(categoria: CategoriaDoGuia, nome: string, site: string | null, contato: { email: string | null; whatsapp: string | null } | null, observacao: string) {
    const comEmail = Boolean(contato?.email)
    await database.insert(prospeccaoOportunidadesTable).values({
      empresa: nome,
      cargo: `Empresa potencial · ${categoria.ramo}`,
      fonte: FONTE_EMPRESA_POTENCIAL,
      link: site,
      cidade: 'São Luís',
      segmento: categoria.segmento,
      servico: categoria.servico,
      email: contato?.email ?? null,
      emailOrigem: contato?.email ? 'Site da empresa' : null,
      whatsapp: contato?.whatsapp ?? null,
      observacao,
      status: comEmail ? 'nova' : 'descartada',
      updatedAt: momento(),
    })
  }

  async function processar(categoria: CategoriaDoGuia, pagina: string) {
    const empresa = await lerEmpresaDoGuia(pagina)
    if (!empresa) return
    const nucleo = nucleoDoNome(empresa.nome)
    if (nucleo.length < 4 || conhecidas.has(nucleo)) return
    conhecidas.add(nucleo)
    if (empresa.site && sitesConhecidos.has(empresa.site)) return
    if (empresa.site) sitesConhecidos.add(empresa.site)
    if (!empresa.site) {
      await cadastrar(categoria, empresa.nome, null, null, 'Sem site no guia de empresas.')
      resultado.semSite++
      return
    }
    const contato = await acharContatoDaEmpresa(empresa.nome, { site: empresa.site, siteConfiavel: true, semBuscaNaWeb: true })
    if (contato?.email) {
      if (faltam <= 0) {
        conhecidas.delete(nucleo) // passou da meta: fica para outro dia
        return
      }
      faltam--
      await cadastrar(categoria, empresa.nome, empresa.site, contato, `E-mail achado em ${empresa.site}.`)
      resultado.novasComEmail++
      resultado.novas.push({ empresa: empresa.nome, email: contato.email })
    } else {
      await cadastrar(categoria, empresa.nome, empresa.site, contato, 'Sem e-mail público no site.')
      resultado.semEmailPublico++
    }
  }

  const fila: { categoria: CategoriaDoGuia; pagina: string }[] = []
  const categorias = embaralhar(CATEGORIAS)
  let proxima = 0

  async function trabalhar() {
    while (faltam > 0 && noPrazo()) {
      let item = fila.shift()
      if (!item) {
        const categoria = categorias[proxima++]
        if (!categoria || proxima > MAX_CATEGORIAS) return
        try {
          for (const pagina of embaralhar(await listarCategoria(categoria.slug))) {
            if (!vistas.has(pagina)) {
              vistas.add(pagina)
              fila.push({ categoria, pagina })
            }
          }
        } catch {
          // categoria indisponível: tenta a próxima
        }
        item = fila.shift()
        if (!item) continue
      }
      try {
        await Promise.race([
          processar(item.categoria, item.pagina),
          new Promise<never>((_, recusar) => setTimeout(() => recusar(new Error('demorou')), LIMITE_POR_EMPRESA_MS)),
        ])
      } catch {
        // página ou site fora do ar: segue para a próxima empresa
      }
    }
  }
  await Promise.all(Array.from({ length: EM_PARALELO }, trabalhar))
  return resultado
}
