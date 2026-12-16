/**
 * Busca de vagas abertas em São Luís (MA) para funções que a Serviscon terceiriza.
 * Lê as páginas públicas de busca do Gupy e do Vagas.com.br, sem login: o botão
 * "Buscar novas vagas" do painel /admin/prospeccao usa este arquivo.
 * LinkedIn e Instagram ficam de fora: só abrem com login e proíbem coleta automática.
 */
import type { DadosOportunidade } from '@/lib/oportunidades'

export type VagaEncontrada = DadosOportunidade

/** Função que a Serviscon oferece × palavras que aparecem no título da vaga */
const SERVICOS_POR_TITULO: { servico: string; titulo: RegExp }[] = [
  { servico: 'Recepção', titulo: /recepcion|operador(a)? de atendimento|atendente de recep/i },
  { servico: 'Portaria', titulo: /porteir|vigia\b|controlador(a)? de acesso/i },
  { servico: 'Jardinagem e Paisagismo', titulo: /jardin|paisag/i },
  { servico: 'Supervisão', titulo: /encarregad|supervisor(a)? de (limpeza|facilities|servi[cç]os)|facilities/i },
  { servico: 'Manutenção Predial', titulo: /predial|eletricista|encanador|pintor|auxiliar de manuten/i },
  { servico: 'Limpeza e Conservação', titulo: /limpeza|servi[cç]os gerais|zelador|faxineir|copeir|conserva[cç][aã]o/i },
]

/** Termos pesquisados nos dois sites */
export const TERMOS_DE_BUSCA = [
  'recepcionista',
  'porteiro',
  'auxiliar de limpeza',
  'serviços gerais',
  'zelador',
  'jardineiro',
  'manutenção predial',
  'eletricista predial',
  'encarregado de limpeza',
  'facilities',
  'copeira',
]

/** Quem anuncia a vaga mas não é cliente: concorrentes, RH, agências e consultorias */
const EMPRESA_DESCARTADA =
  /consultoria|recrut|\brh\b|recursos humanos|talentos|empregos|terceiriz|limpeza|conserva[cç]|facilities|vigil[aâ]ncia|seguran[cç]a|multiservi|prestadora|staffing|outsourcing|serviscon/i

const SEGMENTOS_POR_EMPRESA: { segmento: string; nome: RegExp }[] = [
  { segmento: 'Saúde', nome: /cl[ií]nica|hospital|laborat|sa[uú]de|odonto|rede d.?or|fleury|inlab|m[eé]dic|hapvida/i },
  { segmento: 'Educação', nome: /escola|col[eé]gio|faculdade|universidade|educa|ensino/i },
  { segmento: 'Condomínios', nome: /condom[ií]nio|residencial/i },
  { segmento: 'Shoppings e Varejo', nome: /shopping|loja|supermercad|atacad|varejo|cosm[eé]tic|farm[aá]cia|magazine/i },
  { segmento: 'Industrial', nome: /ind[uú]stria|industrial|f[aá]brica|mineradora|energia|petr[oó]leo/i },
]

const CABECALHOS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
  'Accept-Language': 'pt-BR,pt;q=0.9',
}

const SAO_LUIS = /s[ãa]o lu[ií]s/i

export function servicoDoTitulo(titulo: string) {
  return SERVICOS_POR_TITULO.find(s => s.titulo.test(titulo))?.servico ?? null
}

export function segmentoDaEmpresa(empresa: string, titulo = '') {
  return SEGMENTOS_POR_EMPRESA.find(s => s.nome.test(`${empresa} ${titulo}`))?.segmento ?? 'Escritórios e Empresas'
}

export function empresaDescartada(empresa: string) {
  return EMPRESA_DESCARTADA.test(empresa)
}

function decodificar(texto: string) {
  return texto
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** E-mail escrito no próprio anúncio, se houver (sem os de sistemas e de "não responda") */
export function emailDoTexto(texto: string) {
  const achados = texto.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g) ?? []
  return achados.map(e => e.toLowerCase()).find(e => !/noreply|no-reply|naoresponda|gupy|vagas\.com|sentry|example/.test(e)) ?? null
}

async function baixar(url: string) {
  const resposta = await fetch(url, { headers: CABECALHOS, cache: 'no-store', signal: AbortSignal.timeout(12000) })
  if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`)
  return resposta.text()
}

type VagaGupy = {
  name?: string
  description?: string
  careerPageName?: string
  jobUrl?: string
  city?: string
  publishedDate?: string
}

export function lerGupy(html: string): VagaEncontrada[] {
  const bruto = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1]
  if (!bruto) return []
  let vagas: VagaGupy[] = []
  try {
    vagas = JSON.parse(bruto)?.props?.pageProps?.initialJobList?.data ?? []
  } catch {
    return []
  }

  const resultado: VagaEncontrada[] = []
  for (const vaga of vagas) {
    const cargo = vaga.name?.trim() ?? ''
    const link = vaga.jobUrl?.split('?')[0] ?? ''
    // Algumas empresas deixam o nome genérico: aí vale o endereço da página de carreira (empresa.gupy.io)
    const nomeGenerico = /^p[áa]gina de carreira$/i.test(vaga.careerPageName?.trim() ?? '')
    const empresa = nomeGenerico ? (link.match(/^https?:\/\/([^.]+)\.gupy\.io/)?.[1] ?? '') : (vaga.careerPageName?.trim() ?? '')
    const servico = servicoDoTitulo(cargo)
    if (!cargo || !empresa || !link || !servico) continue
    if (!SAO_LUIS.test(vaga.city ?? '') || empresaDescartada(empresa)) continue

    const email = emailDoTexto(vaga.description ?? '')
    const publicada = vaga.publishedDate ? ` (publicada em ${vaga.publishedDate.slice(0, 10).split('-').reverse().join('/')})` : ''
    resultado.push({
      empresa,
      cargo: `${cargo}${publicada}`,
      fonte: 'Gupy',
      link,
      cidade: 'São Luís',
      segmento: segmentoDaEmpresa(empresa, cargo),
      servico,
      email,
      emailOrigem: email ? 'Anúncio da vaga' : null,
      whatsapp: null,
      observacao: 'Encontrada pela busca automática.',
    })
  }
  return resultado
}

export function lerVagasComBr(html: string): VagaEncontrada[] {
  const resultado: VagaEncontrada[] = []
  for (const bloco of html.split('<li class="vaga').slice(1)) {
    const href = bloco.match(/class="link-detalhes-vaga"[^>]*href="([^"]+)"/)?.[1]
    const cargo = decodificar(bloco.match(/class="link-detalhes-vaga"[^>]*title="([^"]+)"/)?.[1] ?? '')
    const empresa = decodificar(bloco.match(/class="emprVaga">([\s\S]*?)<\/span>/)?.[1] ?? '')
    const local = decodificar(bloco.match(/class="vaga-local">\s*<i[^>]*><\/i>\s*([^<]+)/)?.[1] ?? '')
    const publicada = bloco.match(/class="data-publicacao"><i[^>]*><\/i>(\d\d\/\d\d\/\d{4})/)?.[1]
    const servico = servicoDoTitulo(cargo)
    if (!href || !cargo || !empresa || !servico) continue
    if (!SAO_LUIS.test(local) || empresaDescartada(empresa)) continue

    resultado.push({
      empresa,
      cargo: publicada ? `${cargo} (publicada em ${publicada})` : cargo,
      fonte: 'Vagas.com.br',
      link: `https://www.vagas.com.br${href}`,
      cidade: 'São Luís',
      segmento: segmentoDaEmpresa(empresa, cargo),
      servico,
      email: null,
      emailOrigem: null,
      whatsapp: null,
      observacao: 'Encontrada pela busca automática.',
    })
  }
  return resultado
}

export type ResultadoBusca = {
  vagas: VagaEncontrada[]
  erros: string[]
}

function semAcento(termo: string) {
  return termo.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '-')
}

/** Pesquisa todos os termos nas duas fontes; uma fonte fora do ar não derruba as outras. */
export async function buscarVagas(): Promise<ResultadoBusca> {
  const tarefas: { nome: string; executar: () => Promise<VagaEncontrada[]> }[] = []

  for (const termo of TERMOS_DE_BUSCA) {
    tarefas.push({
      nome: `Gupy "${termo}"`,
      executar: async () =>
        lerGupy(
          await baixar(
            `https://portal.gupy.io/job-search/term=${encodeURIComponent(termo)}&state=${encodeURIComponent('Maranhão')}&city=${encodeURIComponent('São Luís')}`
          )
        ),
    })
    tarefas.push({
      nome: `Vagas.com.br "${termo}"`,
      executar: async () => lerVagasComBr(await baixar(`https://www.vagas.com.br/vagas-de-${semAcento(termo)}-em-sao-luis`)),
    })
  }
  tarefas.push({
    nome: 'Vagas.com.br (todas de São Luís)',
    executar: async () => lerVagasComBr(await baixar('https://www.vagas.com.br/vagas-em-sao-luis')),
  })

  const respostas = await Promise.allSettled(tarefas.map(t => t.executar()))
  const erros: string[] = []
  const vistas = new Set<string>()
  const vagas: VagaEncontrada[] = []

  respostas.forEach((resposta, i) => {
    if (resposta.status === 'rejected') {
      erros.push(`${tarefas[i].nome}: ${resposta.reason instanceof Error ? resposta.reason.message : 'falhou'}`)
      return
    }
    for (const vaga of resposta.value) {
      const chave = vaga.link ?? `${vaga.empresa}|${vaga.cargo}`
      if (vistas.has(chave)) continue
      vistas.add(chave)
      vagas.push(vaga)
    }
  })

  return { vagas, erros }
}
