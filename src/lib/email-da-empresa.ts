/**
 * Descobre o e-mail de contato de uma empresa que anunciou vaga: procura o site dela numa busca
 * pública, lê as páginas de contato e fica com um endereço do MESMO domínio do site.
 * Só aceita o site se o domínio combinar com o nome da empresa, para não escrever à empresa errada.
 */

import { normalizarWhatsapp } from '@/lib/oportunidades'

const CABECALHOS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
  'Accept-Language': 'pt-BR,pt;q=0.9',
}

const PALAVRAS_GENERICAS = /\b(ltda|s\/?a|eireli|me|epp|grupo|clinica|clinicas|hospital|instituto|loja|lojas|comercio|comercial|industria|empresa|de|da|do|das|dos|e|em|sao luis|ma)\b/g

const PREFERIDOS = /^(contato|comercial|atendimento|administrativo|adm|compras|financeiro|sac|faleconosco|fale\.conosco|relacionamento|vendas|geral|info)@/
const EVITAR =
  /^(rh|vagas|vaga|curriculo|trabalheconosco|trabalhe\.conosco|recrutamento|selecao|talentos|lgpd|dpo|privacidade|imprensa|juridico|ouvidoria|compliance|denuncia|noreply|no-reply|naoresponda|webmaster|abuse|postmaster)[.@]|@(sentry|example|email|domain|seudominio|exemplo)/

export const semAcentos = (texto: string) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** "Clínica Visão Perfeita" -> "visaoperfeita"; "Bel Cosméticos (Shopping)" -> "belcosmeticos" */
export function nucleoDoNome(empresa: string) {
  const limpo = semAcentos(empresa)
    .replace(/\(.*?\)/g, ' ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9/ ]+/g, ' ')
    .replace(PALAVRAS_GENERICAS, ' ')
    .replace(/[^a-z0-9]+/g, '')
  return limpo
}

/** O domínio (sem www e sem .com.br) combina com o nome da empresa? */
export function dominioCombina(hostname: string, empresa: string) {
  const nucleo = nucleoDoNome(empresa)
  const partes = semAcentos(hostname).replace(/^www\./, '').split('.')
  const dominio = (partes.length > 2 && ['com', 'org', 'net', 'ind', 'gov', 'edu'].includes(partes[partes.length - 2]) ? partes.slice(0, -2) : partes.slice(0, -1)).join('')
  const plano = dominio.replace(/[^a-z0-9]/g, '')
  if (nucleo.length < 4 || plano.length < 4) return false
  return plano.includes(nucleo) || (plano.length >= 6 && nucleo.includes(plano))
}

async function baixar(url: string, ms = 9000) {
  const resposta = await fetch(url, { headers: CABECALHOS, cache: 'no-store', redirect: 'follow', signal: AbortSignal.timeout(ms) })
  if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`)
  return resposta.text()
}

/** Endereços dos resultados da busca (sem os redirecionamentos do buscador) */
export function enderecosDaBusca(html: string) {
  const achados = [...html.matchAll(/result__a" href="([^"]+)"/g)].map(m => {
    const bruto = m[1].replace(/&amp;/g, '&')
    const destino = bruto.match(/[?&]uddg=([^&]+)/)?.[1]
    try {
      return destino ? decodeURIComponent(destino) : bruto.startsWith('http') ? bruto : ''
    } catch {
      return ''
    }
  })
  return achados.filter(u => /^https?:\/\//.test(u))
}

export function emailsDoHtml(html: string) {
  const texto = html.replace(/&#64;|&commat;|\[at\]|\(at\)/gi, '@').replace(/%40/g, '@')
  const achados = texto.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g) ?? []
  return [...new Set(achados.map(e => e.toLowerCase().replace(/[.]+$/, '')))].filter(e => !/\.(png|jpe?g|gif|svg|webp|css|js)$/.test(e))
}

function dominioRaiz(hostname: string) {
  const partes = hostname.toLowerCase().replace(/^www\./, '').split('.')
  const composto = partes.length > 2 && ['com', 'org', 'net', 'ind', 'gov', 'edu'].includes(partes[partes.length - 2])
  return partes.slice(composto ? -3 : -2).join('.')
}

export function melhorEmail(emails: string[], hostname: string) {
  const raiz = dominioRaiz(hostname)
  const doSite = emails.filter(e => dominioRaiz(e.split('@')[1]) === raiz && !EVITAR.test(e))
  return doSite.find(e => PREFERIDOS.test(e)) ?? doSite[0] ?? null
}

/** Números de WhatsApp ligados no site (botões wa.me, api.whatsapp.com e whatsapp://), só dígitos com DDI */
export function whatsappsDoHtml(html: string) {
  const achados = [
    ...html.matchAll(/wa\.me\/(?:message\/)?\+?(\d{10,15})/gi),
    ...html.matchAll(/whatsapp\.com\/send\/?\?[^"'\s<>]*?phone=\+?(\d{10,15})/gi),
    ...html.matchAll(/whatsapp:\/\/send\?[^"'\s<>]*?phone=\+?(\d{10,15})/gi),
  ].map(m => normalizarWhatsapp(m[1]))
  return [...new Set(achados.filter((n): n is string => Boolean(n)))]
}

/** O texto da página cita o nome da empresa? (evita aceitar site de outra empresa com domínio parecido) */
export function paginaMencionaEmpresa(html: string, empresa: string) {
  const texto = semAcentos(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' '))
  const palavras = semAcentos(empresa)
    .replace(/\(.*?\)/g, ' ')
    .replace(/['’`]/g, '')
    .replace(PALAVRAS_GENERICAS, ' ')
    .split(/[^a-z0-9]+/)
    .filter(p => p.length >= 3)
    .slice(0, 3)
  return palavras.length > 0 && palavras.every(p => texto.includes(p))
}

/** `site`: endereço já conhecido, tentado primeiro. `siteConfiavel`: o site veio de um guia de empresas, então não exige que a página cite o nome nem São Luís. `semBuscaNaWeb`: não consulta o buscador (lança erro se o site não for achado só pelo nome). `exigirLocal`: só aceita o site se ele citar São Luís ou Maranhão (evita homônimo de outra cidade). */
export type OpcoesDaBusca = { site?: string; exigirLocal?: boolean; semBuscaNaWeb?: boolean; siteConfiavel?: boolean }

export type ContatoEncontrado = { email: string | null; whatsapp: string | null; site: string }

/** Endereços prováveis do site a partir do nome (só com nome distintivo, para não cair em site alheio) */
function enderecosProvaveis(empresa: string) {
  const nucleo = nucleoDoNome(empresa)
  if (nucleo.length < 6) return []
  return [`https://www.${nucleo}.com.br`, `https://${nucleo}.com.br`, `https://www.${nucleo}.com`]
}

const citaSaoLuis = (html: string) => /sao luis|maranhao/.test(semAcentos(html))

async function lerSite(origem: string, empresa: string, resultados: string[], exigirNome: boolean, exigirLocal: boolean) {
  const hostname = new URL(origem).hostname
  const paginas = [
    ...resultados.filter(u => new URL(u).origin === origem).slice(0, 2),
    origem,
    `${origem}/contato`,
    `${origem}/fale-conosco`,
    `${origem}/contato/`,
  ]
  const emails: string[] = []
  const zaps: string[] = []
  let respondeu = false
  let local = false
  // páginas baixadas ao mesmo tempo (o tempo da função é curto); lidas em ordem
  const baixadas = await Promise.allSettled([...new Set(paginas)].map(pagina => baixar(pagina, 7000)))
  for (const baixada of baixadas) {
    if (baixada.status !== 'fulfilled') continue // página inexistente: segue
    const html = baixada.value
    if (exigirNome && !respondeu && !paginaMencionaEmpresa(html, empresa)) return { respondeu: false, email: null, whatsapp: null }
    respondeu = true
    if (citaSaoLuis(html)) local = true
    emails.push(...emailsDoHtml(html))
    zaps.push(...whatsappsDoHtml(html))
  }
  if (exigirLocal && !local) return { respondeu, email: null, whatsapp: null }
  return { respondeu, email: melhorEmail(emails, hostname), whatsapp: zaps[0] ?? null }
}

/**
 * Procura e-mail e WhatsApp da empresa. Devolve null se achou o site e não há contato;
 * lança erro se não conseguiu consultar nada (buscador limitando, fora do ar): vale tentar de novo depois.
 */
export async function acharContatoDaEmpresa(empresa: string, opcoes: OpcoesDaBusca = {}): Promise<ContatoEncontrado | null> {
  const { site: siteConhecido, exigirLocal = false, semBuscaNaWeb = false, siteConfiavel = false } = opcoes
  const nucleo = nucleoDoNome(empresa)
  if (nucleo.length < 4) return null

  let algumSiteLido = false
  let melhor: ContatoEncontrado | null = null
  const consideraSite = (origem: string, lido: { respondeu: boolean; email: string | null; whatsapp: string | null }) => {
    if (lido.respondeu) algumSiteLido = true
    if (!lido.email && !lido.whatsapp) return false
    melhor = {
      email: melhor?.email ?? lido.email,
      whatsapp: melhor?.whatsapp ?? lido.whatsapp,
      site: melhor?.site ?? origem,
    }
    return Boolean(melhor.email)
  }

  const candidatos = [...(siteConhecido ? [new URL(siteConhecido).origin] : []), ...enderecosProvaveis(empresa)]
  for (const origem of candidatos) {
    const doGuia = siteConfiavel && origem === (siteConhecido ? new URL(siteConhecido).origin : '')
    if (consideraSite(origem, await lerSite(origem, empresa, [], !doGuia, exigirLocal && !doGuia))) return melhor
    if (algumSiteLido) break
  }

  if (semBuscaNaWeb) {
    if (!algumSiteLido) throw new Error('site não encontrado')
    return melhor
  }

  let resultados: string[] = []
  let consultasComErro = 0
  for (const consulta of [`${empresa} São Luís contato e-mail`, `${empresa} site oficial contato`]) {
    try {
      const html = await baixar(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(consulta)}`, 12000)
      resultados = resultados.concat(enderecosDaBusca(html))
    } catch {
      consultasComErro++
    }
    if (resultados.some(u => dominioCombina(new URL(u).hostname, empresa))) break
  }
  if (resultados.length === 0 && !algumSiteLido) {
    throw new Error(consultasComErro > 0 ? 'busca indisponível' : 'busca sem resultados')
  }

  const sites = [...new Set(resultados.map(u => new URL(u).origin))].filter(o => dominioCombina(new URL(o).hostname, empresa))
  for (const origem of sites.slice(0, 2)) {
    if (consideraSite(origem, await lerSite(origem, empresa, resultados, false, exigirLocal))) return melhor
  }
  return melhor
}
