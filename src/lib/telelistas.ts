/**
 * Descoberta de empresas de São Luís no guia Telelistas (páginas públicas): cada categoria lista
 * 25 empresas (a ordem muda a cada consulta) e a página de cada empresa traz o site, quando há.
 */

import type { SEGMENTOS, SERVICOS } from '@/lib/oportunidades'

export type CategoriaDoGuia = {
  slug: string // trecho da URL: telelistas.net/ma/sao+luis/<slug>
  ramo: string
  segmento: (typeof SEGMENTOS)[number]
  servico: (typeof SERVICOS)[number]
}

export const CATEGORIAS: CategoriaDoGuia[] = [
  { slug: 'construtoras', ramo: 'Construtora', segmento: 'Condomínios', servico: 'Manutenção Predial' },
  { slug: 'empresas+de+engenharia', ramo: 'Engenharia', segmento: 'Escritórios e Empresas', servico: 'Manutenção Predial' },
  { slug: 'imobiliarias', ramo: 'Imobiliária', segmento: 'Condomínios', servico: 'Portaria' },
  { slug: 'condominios', ramo: 'Condomínio', segmento: 'Condomínios', servico: 'Portaria' },
  { slug: 'hoteis', ramo: 'Hotel e pousada', segmento: 'Escritórios e Empresas', servico: 'Limpeza e Conservação' },
  { slug: 'shopping+centers', ramo: 'Shopping center', segmento: 'Shoppings e Varejo', servico: 'Limpeza e Conservação' },
  { slug: 'supermercados', ramo: 'Supermercado', segmento: 'Shoppings e Varejo', servico: 'Limpeza e Conservação' },
  { slug: 'restaurantes', ramo: 'Restaurante', segmento: 'Shoppings e Varejo', servico: 'Limpeza e Conservação' },
  { slug: 'clinicas+medicas', ramo: 'Clínica médica', segmento: 'Saúde', servico: 'Limpeza e Conservação' },
  { slug: 'clinicas+odontologicas', ramo: 'Clínica odontológica', segmento: 'Saúde', servico: 'Limpeza e Conservação' },
  { slug: 'laboratorios+de+analises+clinicas', ramo: 'Laboratório', segmento: 'Saúde', servico: 'Limpeza e Conservação' },
  { slug: 'escritorios+de+contabilidade', ramo: 'Contabilidade', segmento: 'Escritórios e Empresas', servico: 'Recepção' },
  { slug: 'escolas+particulares', ramo: 'Escola particular', segmento: 'Educação', servico: 'Limpeza e Conservação' },
  { slug: 'faculdades+e+universidades', ramo: 'Faculdade', segmento: 'Educação', servico: 'Limpeza e Conservação' },
  { slug: 'creches', ramo: 'Creche e escola infantil', segmento: 'Educação', servico: 'Limpeza e Conservação' },
  { slug: 'pousadas', ramo: 'Pousada', segmento: 'Escritórios e Empresas', servico: 'Limpeza e Conservação' },
  { slug: 'advogados', ramo: 'Escritório de advocacia', segmento: 'Escritórios e Empresas', servico: 'Recepção' },
  { slug: 'farmacias+e+drogarias', ramo: 'Farmácia', segmento: 'Shoppings e Varejo', servico: 'Limpeza e Conservação' },
  { slug: 'lojas+de+moveis', ramo: 'Loja de móveis', segmento: 'Shoppings e Varejo', servico: 'Limpeza e Conservação' },
  { slug: 'materiais+de+construcao', ramo: 'Material de construção', segmento: 'Shoppings e Varejo', servico: 'Limpeza e Conservação' },
  { slug: 'clinicas+veterinarias', ramo: 'Clínica veterinária', segmento: 'Saúde', servico: 'Limpeza e Conservação' },
  { slug: 'oficinas+mecanicas', ramo: 'Oficina mecânica', segmento: 'Industrial', servico: 'Limpeza e Conservação' },
  { slug: 'bancos', ramo: 'Banco', segmento: 'Escritórios e Empresas', servico: 'Recepção' },
]

export type EmpresaDoGuia = { nome: string; site: string | null; paginaDoGuia: string }

const CABECALHOS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
  'Accept-Language': 'pt-BR,pt;q=0.9',
}

const REDES_SOCIAIS = /(facebook|instagram|linkedin|twitter|x\.com|youtube|tiktok|wa\.me|whatsapp|linktr\.ee|google|telelistas)/i

async function baixar(url: string, ms = 12000) {
  const resposta = await fetch(url, { headers: CABECALHOS, cache: 'no-store', signal: AbortSignal.timeout(ms) })
  if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`)
  return resposta.text()
}

function blocosJsonLd(html: string) {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(m => {
    try {
      return [JSON.parse(m[1]) as Record<string, unknown>]
    } catch {
      return []
    }
  })
}

/** Endereços das páginas das empresas listadas numa categoria */
export async function listarCategoria(slug: string) {
  const html = await baixar(`https://www.telelistas.net/ma/sao+luis/${slug}`)
  const lista = blocosJsonLd(html).find(b => b['@type'] === 'ItemList')
  const itens = (lista?.itemListElement as { url?: string }[] | undefined) ?? []
  return itens.map(i => i.url).filter((u): u is string => typeof u === 'string' && u.startsWith('https://www.telelistas.net/'))
}

/** "Construtora Trama em Jardim Renascença" -> "Construtora Trama" (o guia acrescenta " em <bairro>") */
export function nomeSemBairro(nome: string) {
  const posicao = nome.toLowerCase().lastIndexOf(' em ')
  return (posicao > 3 ? nome.slice(0, posicao) : nome).trim()
}

/** Lê a página de uma empresa do guia: nome e site (null se não tem site próprio) */
export async function lerEmpresaDoGuia(paginaDoGuia: string): Promise<EmpresaDoGuia | null> {
  const html = await baixar(paginaDoGuia)
  const negocio = blocosJsonLd(html).find(b => b['@type'] === 'LocalBusiness')
  const nome = typeof negocio?.name === 'string' ? nomeSemBairro(negocio.name) : ''
  if (!nome) return null
  const bruto = html.match(/website-topo"\s+href="([^"]+)"/)?.[1]
  let site: string | null = null
  try {
    const url = bruto ? new URL(bruto.replace(/&amp;/g, '&')) : null
    site = url && /^https?:$/.test(url.protocol) && !REDES_SOCIAIS.test(url.hostname) ? url.origin : null
  } catch {
    site = null
  }
  return { nome, site, paginaDoGuia }
}
