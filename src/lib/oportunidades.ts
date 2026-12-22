/**
 * Oportunidades de prospecção: empresas que anunciaram vagas para funções que a Serviscon
 * terceiriza. Cadastradas no painel /admin/prospeccao; as aprovadas vão para a aba CONTATOS
 * da planilha de prospecção (scripts/planilha-prospeccao.gs) na próxima sincronização.
 */

export const FONTES = ['LinkedIn', 'Gupy', 'Vagas.com.br', 'Instagram', 'Outro']

/** Fonte das empresas achadas pela aba "Empresas potenciais" (não é uma vaga anunciada); fica fora do formulário de vagas */
export const FONTE_EMPRESA_POTENCIAL = 'Busca de empresas'

/** Fonte dos e-mails digitados no painel (aba "Prospecção de e-mail" → Adicionar e-mails) */
export const FONTE_MANUAL = 'Cadastro manual'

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
  aprovada: 'Na fila da planilha',
  na_planilha: 'Na planilha',
  descartada: 'Descartada',
  whatsapp_enviado: 'WhatsApp enviado',
  whatsapp_na_planilha: 'WhatsApp na planilha',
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
  whatsapp: string | null
  observacao: string | null
}

/** Número de WhatsApp só com dígitos e DDI 55 ("(98) 99999-0000" -> "5598999990000"); null se não parecer um celular/fixo do Brasil */
export function normalizarWhatsapp(valor: unknown) {
  if (typeof valor !== 'string') return null
  let digitos = valor.replace(/\D/g, '').replace(/^0+/, '')
  if (digitos.length === 10 || digitos.length === 11) digitos = `55${digitos}`
  return /^55[1-9]\d[2-9]\d{7,8}$/.test(digitos) ? digitos : null
}

const OFERTA_POR_SERVICO: Record<string, string> = {
  'Limpeza e Conservação': 'limpeza e conservação',
  'Limpeza de Vidros e Fachadas': 'limpeza de vidros e fachadas',
  'Limpeza Pós-Obra': 'limpeza pós-obra',
  Portaria: 'portaria',
  Recepção: 'recepção',
  'Jardinagem e Paisagismo': 'jardinagem e paisagismo',
  'Manutenção Predial': 'manutenção predial',
  Supervisão: 'supervisão operacional',
}

/** Mensagem pronta para o primeiro contato por WhatsApp com a empresa que anunciou a vaga */
export function mensagemWhatsapp(o: { empresa: string; cargo: string; servico: string | null }) {
  const vaga = o.cargo.replace(/\s*\(publicada em [^)]*\)\s*$/i, '').trim()
  const oferta = (o.servico && OFERTA_POR_SERVICO[o.servico]) || 'serviços de limpeza, portaria e recepção'
  return [
    `Olá! Tudo bem? Aqui é da Serviscon, empresa de São Luís que terceiriza ${oferta}.`,
    `Vimos que a ${o.empresa} está com a vaga de "${vaga}" aberta. Em vez de contratar e administrar essa equipe, a Serviscon pode assumir o serviço, com profissionais treinados e supervisão, e a ${o.empresa} foca no seu negócio.`,
    'Posso te enviar uma proposta sem compromisso? Com quem falo sobre isso?',
  ].join('\n\n')
}

export function linkWhatsapp(numero: string, mensagem: string) {
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}`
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
    whatsapp: normalizarWhatsapp(corpo.whatsapp),
    observacao: opcional(corpo.observacao, 1000),
  }

  const erros: string[] = []
  if (!dados.empresa) erros.push('Informe a empresa')
  if (!dados.cargo) erros.push('Informe a vaga anunciada')
  if (!dados.fonte) erros.push('Escolha onde a vaga foi encontrada')
  if (dados.link && !/^https?:\/\//i.test(dados.link)) erros.push('O link da vaga deve começar com http:// ou https://')
  if (dados.email && !emailValido(dados.email)) erros.push('E-mail inválido')
  if (texto(corpo.whatsapp) && !dados.whatsapp) erros.push('WhatsApp inválido: use o DDD e o número, por exemplo (98) 99999-0000')
  return { dados, erros }
}
