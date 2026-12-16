/**
 * Oportunidades de prospecção: empresas que anunciaram vagas para funções que a Serviscon
 * terceiriza. Cadastradas no painel /admin/prospeccao; as aprovadas vão para a aba CONTATOS
 * da planilha de prospecção (scripts/planilha-prospeccao.gs) na próxima sincronização.
 */

export const FONTES = ['LinkedIn', 'Gupy', 'Vagas.com.br', 'Instagram', 'Outro']

export const ORIGENS_EMAIL = ['Anúncio da vaga', 'Site da empresa', 'Cadastro do CNPJ', 'Outro']

// Iguais aos da planilha (SEGMENTOS e SERVICOS em scripts/planilha-prospeccao.gs)
export const SEGMENTOS = [
  'Condomínios',
  'Shoppings e Varejo',
  'Educação',
  'Saúde',
  'Industrial',
  'Órgãos Públicos',
  'Escritórios e Empresas',
  'Outro',
]

export const SERVICOS = [
  'Limpeza e Conservação',
  'Limpeza de Vidros e Fachadas',
  'Limpeza Pós-Obra',
  'Portaria',
  'Recepção',
  'Jardinagem e Paisagismo',
  'Manutenção Predial',
  'Supervisão',
]

export const STATUS_OPORTUNIDADE = {
  nova: 'Nova',
  aprovada: 'Aprovada',
  na_planilha: 'Na planilha',
  descartada: 'Descartada',
} as const

export type StatusOportunidade = keyof typeof STATUS_OPORTUNIDADE

export type DadosOportunidade = {
  empresa: string
  cargo: string
  fonte: string
  link: string | null
  cidade: string | null
  segmento: string | null
  servico: string | null
  email: string | null
  emailOrigem: string | null
  observacao: string | null
}

export function emailValido(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

function texto(valor: unknown, max = 200) {
  return typeof valor === 'string' ? valor.trim().slice(0, max) : ''
}

function opcional(valor: unknown, max = 200) {
  return texto(valor, max) || null
}

function daLista(valor: unknown, lista: string[]) {
  const escolhido = texto(valor)
  return lista.includes(escolhido) ? escolhido : null
}

/** Lê e valida os campos enviados pelo painel. */
export function lerOportunidade(corpo: Record<string, unknown>): { dados: DadosOportunidade; erros: string[] } {
  const email = texto(corpo.email).toLowerCase()
  const link = texto(corpo.link, 1000)
  const dados: DadosOportunidade = {
    empresa: texto(corpo.empresa),
    cargo: texto(corpo.cargo),
    fonte: daLista(corpo.fonte, FONTES) ?? '',
    link: link || null,
    cidade: opcional(corpo.cidade, 100),
    segmento: daLista(corpo.segmento, SEGMENTOS),
    servico: daLista(corpo.servico, SERVICOS),
    email: email || null,
    emailOrigem: email ? daLista(corpo.emailOrigem, ORIGENS_EMAIL) : null,
    observacao: opcional(corpo.observacao, 1000),
  }

  const erros: string[] = []
  if (!dados.empresa) erros.push('Informe a empresa')
  if (!dados.cargo) erros.push('Informe a vaga anunciada')
  if (!dados.fonte) erros.push('Escolha onde a vaga foi encontrada')
  if (dados.link && !/^https?:\/\//i.test(dados.link)) erros.push('O link da vaga deve começar com http:// ou https://')
  if (dados.email && !emailValido(dados.email)) erros.push('E-mail inválido')
  return { dados, erros }
}
