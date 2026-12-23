import { sql } from 'drizzle-orm'
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import type { Foto } from '@/lib/fotos'

export const noticiasTable = sqliteTable('noticias', {
  id: integer().primaryKey({ autoIncrement: true }),
  titulo: text().notNull(),
  resumo: text().notNull(),
  categoria: text().notNull(), // Institucional, Eventos, Treinamentos, etc
  data: text().notNull(), // ISO string: YYYY-MM-DD
  imagemUrl: text(), // Imagem de capa (sempre a primeira de `imagens`)
  imagens: text({ mode: 'json' }).$type<Foto[] | string[]>(), // Até 4 fotos (url + enquadramento); a primeira é a capa
  conteudo: text().notNull(), // HTML ou texto simples
  slug: text().notNull().unique(),
  status: text('status').default('rascunho').notNull(), // 'rascunho' ou 'publicado'
  deletedAt: text(), // Soft delete: ISO string ou null
  createdAt: text()
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
  updatedAt: text()
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
})

export type Noticia = typeof noticiasTable.$inferSelect
export type NoticiaInsert = typeof noticiasTable.$inferInsert

export const candidaturasTable = sqliteTable('candidaturas', {
  id: integer().primaryKey({ autoIncrement: true }),
  area: text().notNull(), // id da vaga em src/lib/vagas.ts
  nome: text().notNull(),
  email: text().notNull(),
  telefone: text().notNull(),
  cidade: text().notNull(),
  bairro: text(), // Obrigatório no formulário; nulo só em candidaturas anteriores ao campo
  respostas: text({ mode: 'json' }).$type<Record<string, string>>(), // Campos específicos da área: { label: resposta }
  observacoes: text(),
  curriculoUrl: text().notNull(),
  curriculoNome: text().notNull(),
  status: text().default('novo').notNull(), // 'novo' ou 'analisado'
  createdAt: text()
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
})

export type Candidatura = typeof candidaturasTable.$inferSelect

// Prospecção por e-mail: quem pediu para não receber mais (link no rodapé dos e-mails)
export const prospeccaoDescadastrosTable = sqliteTable('prospeccao_descadastros', {
  email: text().primaryKey(), // sempre em minúsculas
  createdAt: text()
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
})

// Prospecção por e-mail: última foto da planilha, enviada pelo Apps Script, para o painel
export const prospeccaoPainelTable = sqliteTable('prospeccao_painel', {
  id: integer().primaryKey(), // sempre 1
  dados: text({ mode: 'json' }).notNull(),
  updatedAt: text()
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
})

// Prospecção: empresas que estão contratando para funções que a Serviscon terceiriza
// (vagas no LinkedIn, Gupy, Vagas.com.br, Instagram...). Aprovadas, vão para a aba CONTATOS
// da planilha na próxima sincronização e entram na sequência de e-mails.
export const prospeccaoOportunidadesTable = sqliteTable('prospeccao_oportunidades', {
  id: integer().primaryKey({ autoIncrement: true }),
  empresa: text().notNull(),
  cargo: text().notNull(), // vaga anunciada: "Porteiro", "Auxiliar de limpeza"...
  fonte: text().notNull(), // LinkedIn, Gupy, Vagas.com.br, Instagram, Outro
  link: text(), // anúncio da vaga
  cidade: text(),
  segmento: text(), // mesmos segmentos da planilha
  servico: text(), // serviço da Serviscon que atende a vaga
  email: text(), // sempre em minúsculas
  emailOrigem: text(), // onde o e-mail foi encontrado: Anúncio, Site da empresa, CNPJ, Outro
  whatsapp: text(), // só dígitos com DDI (5598...), quando não há e-mail: o painel monta a mensagem pronta
  observacao: text(),
  nome: text(), // nome da pessoa de contato (cadastro manual): o e-mail começa com "Olá, Fulano!"
  frase: text(), // frase personalizada do 1º e-mail (cadastro manual)
  status: text().default('nova').notNull(), // 'nova', 'aprovada', 'na_planilha', 'descartada', 'whatsapp_enviado' ou 'whatsapp_na_planilha'
  enviadaPlanilhaEm: text(),
  whatsappEnviadoEm: text(), // quando foi marcado como enviado pelo WhatsApp (vai para a aba WHATSAPP da planilha)
  createdAt: text()
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
  updatedAt: text()
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
})

export type Oportunidade = typeof prospeccaoOportunidadesTable.$inferSelect

// Prospecção: contatos que o painel mandou tirar da aba CONTATOS. A planilha apaga a linha
// na próxima sincronização e confirma; aí o e-mail sai desta fila.
export const prospeccaoRemocoesTable = sqliteTable('prospeccao_remocoes', {
  email: text().primaryKey(), // sempre em minúsculas
  createdAt: text()
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
})

// Prospecção: registro permanente de cada envio (e-mail e WhatsApp) e evento da sequência,
// copiado das abas ENVIOS e WHATSAPP da planilha a cada sincronização. Nunca é apagado pela
// planilha: se linhas sumirem de lá, o histórico e o relatório continuam completos.
export const prospeccaoEnviosTable = sqliteTable('prospeccao_envios', {
  id: integer().primaryKey({ autoIncrement: true }),
  chave: text().notNull().unique(), // canal|destino|etapa|dia|resultado: o mesmo envio não entra duas vezes
  canal: text().notNull(), // 'email' ou 'whatsapp'
  dataHora: text().notNull(), // "dd/MM/aaaa HH:mm" (horário de São Luís), como na planilha
  dia: text().notNull(), // "aaaa-MM-dd"
  mes: text().notNull(), // "aaaa-MM"
  empresa: text(),
  nome: text(),
  destino: text().notNull(), // e-mail (minúsculas) ou WhatsApp
  segmento: text(),
  etapa: text(), // "1/4"... (e-mail) ou vazio
  assunto: text(),
  resultado: text().notNull(), // Enviado, Respondeu..., Descadastrou-se, Falhou..., Removido pelo painel
  origem: text().default('planilha').notNull(), // 'planilha' ou 'gmail' (recuperado da caixa Enviados)
  createdAt: text()
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
})

export type EnvioProspeccao = typeof prospeccaoEnviosTable.$inferSelect
