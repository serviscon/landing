/**
 * Prospecção ativa por e-mail: planilha "PROSPECÇÃO ATIVA - E-MAILS".
 *
 * Você coloca os contatos na aba CONTATOS (uma linha por e-mail) e o script envia, em dias
 * úteis, uma sequência de 4 e-mails personalizados com o nome, a empresa, o segmento e a
 * cidade de cada um. Cada envio fica registrado na aba ENVIOS e aparece no painel
 * landing.serviscon.com.br/admin/prospeccao.
 *
 * Os e-mails saem de REMETENTE (comercial@serviscon.com.br). Instale este script logado
 * nessa conta: assim o envio sai dela e as respostas chegam nela. Se instalar por outra
 * conta, o script só envia se comercial@ estiver configurado nela como "Enviar e-mail como"
 * (Gmail > Configurações > Contas); senão, ele não envia nada e avisa o motivo.
 *
 * Como instalar (uma vez), logado em comercial@serviscon.com.br:
 * 1. Abra a planilha, menu Extensões > Apps Script.
 * 2. Apague o conteúdo do editor, cole este arquivo e troque SEGREDO pelo mesmo valor
 *    da variável PROSPECCAO_SECRET da Vercel. Salve.
 * 3. Rode uma vez a função instalar (Executar > instalar) e autorize. Ela cria a aba ENVIOS,
 *    a lista de status, o menu "Prospecção" na planilha, o envio diário automático e a
 *    atualização do painel do site a cada 10 minutos, já enviando o 1º e-mail dos contatos novos.
 *
 * Cada envio também fica guardado no site (registro permanente): se linhas forem apagadas das
 * abas ENVIOS ou WHATSAPP, o painel e o relatório continuam contando tudo. As duas abas ficam
 * protegidas com aviso contra exclusão acidental. Se algo sumiu, use o menu Prospecção →
 * "Recuperar envios do Gmail".
 *
 * Não é preciso implantar como app da Web: o descadastro e o painel ficam no site
 * (landing.serviscon.com.br/descadastro e /admin/prospeccao). A planilha conversa com o
 * site pela função sincronizar.
 *
 * Oportunidades: empresas com vagas abertas cadastradas e aprovadas no painel do site
 * (aba Oportunidades) entram sozinhas no fim da aba CONTATOS na sincronização seguinte,
 * com a vaga e o link na coluna OBSERVAÇÃO, e começam a sequência no próximo envio.
 *
 * WhatsApp: as empresas sem e-mail são contatadas pelo WhatsApp no painel do site. Quando você
 * clica em "Marcar como enviado", a sincronização seguinte registra a empresa, o número e a
 * vaga na aba WHATSAPP, com STATUS "ENVIADO" e a data/hora do envio.
 */

const SEGREDO = 'COLE_AQUI_O_SEGREDO'

const ENVIO_ATIVO = true
const REMETENTE = 'comercial@serviscon.com.br'
const RESPONDER_PARA = REMETENTE
const NOME_REMETENTE = 'Serviscon'
const FUSO = 'America/Fortaleza'
const HORA_DO_ENVIO = 9 // envio diário, em dias úteis
// Máximo de e-mails de prospecção por dia. Conta Gmail comum: até 100 por dia no total;
// Google Workspace: até 1.500. Começar com pouco protege a reputação do remetente.
const LIMITE_DIARIO = 40
// Antes de cada envio, procura na caixa desta conta se o contato já respondeu ou se o
// e-mail voltou. Só funciona se a conta que envia for a mesma que recebe as respostas.
const DETECTAR_RESPOSTAS = true

const SITE = 'https://landing.serviscon.com.br'
const WHATSAPP = 'https://wa.me/5598986133076?text=' +
  encodeURIComponent('Olá! Recebi o e-mail da Serviscon e gostaria de falar sobre uma proposta.')

const ABA_CONTATOS = 'CONTATOS'
const ABA_ENVIOS = 'ENVIOS'
const ABA_WHATSAPP = 'WHATSAPP'

const STATUS = {
  NOVO: '', // linha nova, ainda sem envio: o próximo disparo começa a sequência
  ATIVA: 'Ativa',
  PAUSADA: 'Pausada',
  RESPONDEU: 'Respondeu',
  CLIENTE: 'Cliente',
  DESCADASTRADO: 'Descadastrado',
  CONCLUIDA: 'Concluída',
  INVALIDO: 'E-mail inválido',
  DUPLICADO: 'Duplicado',
}

const SEGMENTOS = [
  'Condomínios',
  'Shoppings e Varejo',
  'Educação',
  'Saúde',
  'Industrial',
  'Órgãos Públicos',
  'Escritórios e Empresas',
  'Outro',
]

const SERVICOS = [
  ['Limpeza e Conservação', 'Ambientes limpos, organizados e seguros todos os dias.'],
  ['Limpeza de Vidros e Fachadas', 'Vidros e fachadas impecáveis, inclusive em altura.'],
  ['Limpeza Pós-Obra', 'Ambiente livre de resíduos e pronto para uso após a obra.'],
  ['Portaria', 'Controle de acesso e atendimento a visitantes, de dia e de noite.'],
  ['Recepção', 'Primeira impressão cordial e profissional para sua empresa.'],
  ['Jardinagem e Paisagismo', 'Áreas verdes bem cuidadas e valorizadas.'],
  ['Manutenção Predial', 'Elétrica, hidráulica e reparos preventivos e corretivos.'],
  ['Supervisão', 'Acompanhamento constante da equipe e da qualidade.'],
]

/**
 * Colunas da aba CONTATOS. Cada informação é lida da coluna cujo título (linha 1) bate com
 * um dos nomes aceitos, em qualquer ordem e ignorando acentos/maiúsculas. Colunas que
 * faltarem são criadas no fim do cabeçalho.
 */
const CAMPOS = [
  { chave: 'empresa', aceitos: ['EMPRESA', 'RAZAO SOCIAL', 'CONDOMINIO'], nova: 'EMPRESA' },
  { chave: 'nome', aceitos: ['NOME', 'NOME DO CONTATO', 'RESPONSAVEL', 'CONTATO'], nova: 'NOME' },
  { chave: 'email', aceitos: ['E-MAIL', 'EMAIL'], nova: 'E-MAIL' },
  { chave: 'segmento', aceitos: ['SEGMENTO', 'RAMO', 'SETOR'], nova: 'SEGMENTO' },
  { chave: 'cidade', aceitos: ['CIDADE', 'MUNICIPIO'], nova: 'CIDADE' },
  { chave: 'servico', aceitos: ['SERVIÇO DE INTERESSE', 'SERVIÇO', 'SERVIÇOS'], nova: 'SERVIÇO DE INTERESSE' },
  { chave: 'frase', aceitos: ['FRASE PERSONALIZADA', 'FRASE'], nova: 'FRASE PERSONALIZADA' },
  { chave: 'observacao', aceitos: ['OBSERVAÇÃO', 'OBSERVAÇÕES', 'OBS'], nova: 'OBSERVAÇÃO' },
  { chave: 'status', aceitos: ['STATUS'], nova: 'STATUS' },
  { chave: 'enviados', aceitos: ['E-MAILS ENVIADOS'], nova: 'E-MAILS ENVIADOS' },
  { chave: 'ultimo', aceitos: ['ÚLTIMO ENVIO'], nova: 'ÚLTIMO ENVIO' },
  { chave: 'proximo', aceitos: ['PRÓXIMO E-MAIL'], nova: 'PRÓXIMO E-MAIL' },
]

const COLUNAS_ENVIOS = ['DATA/HORA', 'EMPRESA', 'NOME', 'E-MAIL', 'SEGMENTO', 'E-MAIL Nº', 'ASSUNTO', 'RESULTADO']
const COLUNAS_WHATSAPP = ['DATA/HORA DO ENVIO', 'EMPRESA', 'WHATSAPP', 'VAGA', 'SEGMENTO', 'SERVIÇO DE INTERESSE', 'LINK DA VAGA', 'OBSERVAÇÃO', 'STATUS']

/**
 * A sequência: dia (contado a partir do 1º envio) e conteúdo de cada e-mail.
 * Para mudar textos ou prazos, edite aqui e publique uma nova versão.
 */
const SEQUENCIA = [
  { dia: 0, montar: emailApresentacao },
  { dia: 4, montar: emailServicos },
  { dia: 9, montar: emailDiferenciais },
  { dia: 16, montar: emailUltimo },
]

// ---------------------------------------------------------------- instalação e menu

/**
 * Rode UMA vez pelo editor (Executar > instalar): autoriza o envio, prepara as abas,
 * a lista de status e de segmentos, e cria o envio diário às 9h.
 */
function instalar() {
  const planilha = SpreadsheetApp.getActiveSpreadsheet()
  const contatos = abaContatos()
  contatos.setName(ABA_CONTATOS)
  const colunas = colunasDoCabecalho(contatos)

  contatos.setFrozenRows(1)
  contatos.getRange(1, 1, 1, colunas.total)
    .setFontWeight('bold')
    .setBackground('#1e3a8a')
    .setFontColor('#ffffff')

  const linhas = contatos.getMaxRows() - 1
  contatos.getRange(2, colunas.status + 1, linhas, 1).setDataValidation(
    SpreadsheetApp.newDataValidation()
      .requireValueInList(Object.keys(STATUS).map(chave => STATUS[chave]).filter(Boolean), true)
      .setAllowInvalid(true)
      .build())
  contatos.getRange(2, colunas.segmento + 1, linhas, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(SEGMENTOS, true).setAllowInvalid(true).build())
  contatos.getRange(2, colunas.servico + 1, linhas, 1).setDataValidation(
    SpreadsheetApp.newDataValidation()
      .requireValueInList(SERVICOS.map(servico => servico[0]).concat(['Mais de um serviço']), true)
      .setAllowInvalid(true)
      .build())

  const envios = abaEnvios()
  envios.setFrozenRows(1)
  abaWhatsapp()
  protegerHistorico()

  ScriptApp.getProjectTriggers()
    .filter(gatilho => ['enviarSequencia', 'sincronizar'].indexOf(gatilho.getHandlerFunction()) !== -1)
    .forEach(gatilho => ScriptApp.deleteTrigger(gatilho))
  ScriptApp.newTrigger('enviarSequencia').timeBased().everyDays(1).atHour(HORA_DO_ENVIO).inTimezone(FUSO).create()
  ScriptApp.newTrigger('sincronizar').timeBased().everyMinutes(10).create()

  // Autoriza o Gmail e confere se esta conta pode enviar como REMETENTE
  const conta = normalizarEmail(Session.getEffectiveUser().getEmail())
  const podeEnviar = conta === normalizarEmail(REMETENTE) ||
    GmailApp.getAliases().map(normalizarEmail).indexOf(normalizarEmail(REMETENTE)) !== -1
  if (!podeEnviar) {
    planilha.toast('Atenção: instale logado em ' + REMETENTE + '. Desta conta (' + conta + ') nada será enviado.', 'Prospecção', 15)
    console.warn('Esta conta (' + conta + ') não pode enviar como ' + REMETENTE + ': instale o script logado nela.')
  }

  try {
    sincronizar()
  } catch (erro) {
    planilha.toast('Instalado, mas o site não respondeu: confira o SEGREDO. ' + erro, 'Prospecção', 15)
    throw erro
  }

  planilha.toast('Prospecção instalada: envio diário às ' + HORA_DO_ENVIO + 'h, em dias úteis.', 'Serviscon', 8)
  console.log('Prospecção instalada: envio diário às ' + HORA_DO_ENVIO + 'h, em dias úteis, até ' + LIMITE_DIARIO + ' por dia.')
}

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Prospecção')
    .addItem('Enviar agora (contatos novos e com envio vencido)', 'enviarAgora')
    .addItem('Receber os 4 e-mails de teste no meu e-mail', 'testarSequencia')
    .addItem('Atualizar painel do site', 'atualizarPainel')
    .addItem('Recuperar envios do Gmail', 'recuperarEnviosDoGmail')
    .addSeparator()
    .addItem('Instalar / reinstalar', 'instalar')
    .addToUi()
}

function atualizarPainel() {
  const total = sincronizar() || 0
  SpreadsheetApp.getActiveSpreadsheet().toast('Painel do site atualizado. ' + total + ' e-mail(s) enviado(s).', 'Prospecção', 6)
}

function enviarAgora() {
  const total = enviarSequencia(true)
  SpreadsheetApp.getActiveSpreadsheet().toast(total + ' e-mail(s) enviado(s).', 'Prospecção', 8)
}

// ---------------------------------------------------------------- envio diário

/**
 * Envio. O 1º e-mail sai assim que o contato entra na planilha (modo 'novos', chamado pela
 * sincronização a cada 10 minutos, qualquer dia e hora). O disparo diário das HORA_DO_ENVIO
 * horas, em dias úteis, cuida da cadência: envia o próximo e-mail (2º, 3º e 4º) das linhas
 * Ativa com a data vencida e pega qualquer linha nova que tenha sobrado. Devolve quantos
 * e-mails saíram.
 */
function enviarSequencia(modo) {
  if (!ENVIO_ATIVO) return 0
  const soNovos = modo === 'novos'
  const diaDaSemana = Number(Utilities.formatDate(new Date(), FUSO, 'u')) // 1 = segunda ... 7 = domingo
  // O gatilho diário passa um objeto de evento: só true (menu "Enviar agora") conta como manual
  if (!soNovos && modo !== true && diaDaSemana >= 6) return 0

  const lock = LockService.getScriptLock()
  if (!lock.tryLock(30000)) return 0
  let enviados = 0
  let adicionados = { emails: [], whatsapp: [] }
  try {
    // Sem a lista de descadastros do site, não envia (para não escrever a quem pediu para sair)
    adicionados = receberDoSite()

    const aba = abaContatos()
    const colunas = colunasDoCabecalho(aba)
    const valores = aba.getDataRange().getValues()
    const hoje = dataTexto(new Date())
    let restantes = Math.max(0, LIMITE_DIARIO - enviadosHoje())

    // E-mails que já estão (ou estiveram) em sequência não recebem de novo
    const vistos = {}
    for (let i = 1; i < valores.length; i++) {
      const email = normalizarEmail(valores[i][colunas.email])
      const status = String(valores[i][colunas.status]).trim()
      if (email && status && status !== STATUS.DUPLICADO && status !== STATUS.INVALIDO) vistos[email] = true
    }

    for (let i = 1; i < valores.length; i++) {
      const linha = valores[i]
      const numeroLinha = i + 1
      const dados = lerLinha(linha, colunas)
      const status = dados.status

      if (status === STATUS.NOVO) {
        if (!dados.email) continue // linha vazia
        if (!emailValido(dados.email)) {
          marcar(aba, colunas, numeroLinha, STATUS.INVALIDO)
          continue
        }
        const chave = normalizarEmail(dados.email)
        if (vistos[chave]) {
          marcar(aba, colunas, numeroLinha, STATUS.DUPLICADO)
          continue
        }
        vistos[chave] = true
      } else if (status === STATUS.ATIVA) {
        if (soNovos) continue // a cadência (e-mails 2 a 4) só sai no disparo diário
        const proximo = linha[colunas.proximo] instanceof Date ? dataTexto(linha[colunas.proximo]) : String(linha[colunas.proximo]).trim()
        if (proximo && proximo > hoje) continue
      } else {
        continue
      }

      if (restantes <= 0 || MailApp.getRemainingDailyQuota() <= 5) {
        console.warn('Limite do dia atingido: o restante sai no próximo dia útil.')
        break
      }

      // Já em sequência: se respondeu ou o e-mail voltou, não envia mais
      const verificacao = status === STATUS.ATIVA ? verificarCaixa(dados.email) : ''
      if (verificacao) {
        marcar(aba, colunas, numeroLinha, verificacao)
        registrar(dados, '', '', verificacao === STATUS.RESPONDEU ? 'Respondeu: sequência parada' : 'E-mail voltou: sequência parada')
        continue
      }

      try {
        if (enviarProximo(aba, colunas, numeroLinha, dados)) {
          enviados++
          restantes--
        }
      } catch (erro) {
        console.error('Falha no envio (linha ' + numeroLinha + '): ' + erro)
        registrar(dados, (Number(dados.enviados) || 0) + 1, '', 'Falhou: ' + String(erro).slice(0, 200))
        if (String(erro).indexOf('não pode enviar como') !== -1) break // conta errada: não adianta tentar os outros
      }
    }
  } finally {
    lock.releaseLock()
  }

  try {
    trocarComSite(dadosDoPainel(), adicionados)
  } catch (erro) {
    console.warn('Envios feitos, mas o painel do site não foi atualizado: ' + erro)
  }
  return enviados
}

function enviarProximo(aba, colunas, numeroLinha, dados) {
  const enviados = Number(dados.enviados) || 0
  const etapa = SEQUENCIA[enviados]
  if (!etapa) {
    marcar(aba, colunas, numeroLinha, STATUS.CONCLUIDA)
    return false
  }

  const email = etapa.montar(personalizar(dados))
  enviarEmail(dados.email.trim(), email.assunto, modelo(email, dados))

  const seguinte = SEQUENCIA[enviados + 1]
  aba.getRange(numeroLinha, colunas.enviados + 1).setValue(String(enviados + 1))
  aba.getRange(numeroLinha, colunas.ultimo + 1).setNumberFormat('@').setValue(Utilities.formatDate(new Date(), FUSO, 'dd/MM/yyyy HH:mm'))
  aba.getRange(numeroLinha, colunas.proximo + 1).setValue(seguinte ? dataTexto(somarDias(new Date(), seguinte.dia - etapa.dia)) : '')
  aba.getRange(numeroLinha, colunas.status + 1).setValue(seguinte ? STATUS.ATIVA : STATUS.CONCLUIDA)

  registrar(dados, enviados + 1, email.assunto, 'Enviado')
  return true
}

/**
 * Envia sempre como REMETENTE: direto, se o script roda nessa conta, ou pelo
 * "Enviar e-mail como" do Gmail. Em qualquer outro caso, não envia.
 */
function enviarEmail(para, assunto, html) {
  const conta = normalizarEmail(Session.getEffectiveUser().getEmail())
  const remetente = normalizarEmail(REMETENTE)
  const opcoes = { htmlBody: html, name: NOME_REMETENTE, replyTo: RESPONDER_PARA }
  if (conta === remetente) {
    GmailApp.sendEmail(para, assunto, '', opcoes)
    return
  }
  if (GmailApp.getAliases().map(normalizarEmail).indexOf(remetente) !== -1) {
    opcoes.from = REMETENTE
    GmailApp.sendEmail(para, assunto, '', opcoes)
    return
  }
  throw new Error('Este script está instalado em ' + conta + ', que não pode enviar como ' + REMETENTE +
    '. Instale-o logado em ' + REMETENTE + '.')
}

function marcar(aba, colunas, numeroLinha, status) {
  aba.getRange(numeroLinha, colunas.status + 1).setValue(status)
  aba.getRange(numeroLinha, colunas.proximo + 1).setValue('')
}

// Procura resposta do contato ou devolução do e-mail na caixa da conta que envia
function verificarCaixa(email) {
  if (!DETECTAR_RESPOSTAS) return ''
  try {
    const endereco = normalizarEmail(email)
    if (GmailApp.search('from:' + endereco + ' newer_than:90d', 0, 1).length > 0) return STATUS.RESPONDEU
    if (GmailApp.search('from:mailer-daemon "' + endereco + '" newer_than:90d', 0, 1).length > 0) return STATUS.INVALIDO
  } catch (erro) {
    console.warn('Não foi possível verificar a caixa de entrada: ' + erro)
  }
  return ''
}

/**
 * Rode pelo editor ou pelo menu para receber os 4 e-mails no seu e-mail, do jeito que o
 * contato vai receber. Não grava nada na planilha.
 */
function testarSequencia() {
  const para = Session.getActiveUser().getEmail() || RESPONDER_PARA
  const dados = {
    nome: 'Maria Souza',
    empresa: 'Condomínio Jardins',
    email: para,
    segmento: 'Condomínios',
    cidade: 'São Luís',
    servico: 'Portaria',
    frase: 'Vi que o condomínio passou por uma reforma recente na área comum.',
  }
  SEQUENCIA.forEach((etapa, i) => {
    const email = etapa.montar(personalizar(dados))
    enviarEmail(para, '[TESTE ' + (i + 1) + '/' + SEQUENCIA.length + '] ' + email.assunto, modelo(email, dados))
  })
  try {
    SpreadsheetApp.getActiveSpreadsheet().toast('Os 4 e-mails de teste foram enviados para ' + para + ' (remetente ' + REMETENTE + ').', 'Prospecção', 8)
  } catch (erro) {
    console.log('Os 4 e-mails de teste foram enviados para ' + para + '.')
  }
}

// ---------------------------------------------------------------- personalização

/** Textos por segmento: a dor mais comum de cada tipo de cliente e como ajudamos. */
const TEXTO_SEGMENTO = {
  'condominios': {
    publico: 'condomínios',
    dor: 'manter áreas comuns limpas, portaria confiável e moradores satisfeitos, sem o síndico ter que administrar faltas, férias e encargos de funcionários',
    servicos: ['Portaria', 'Limpeza e Conservação', 'Jardinagem e Paisagismo'],
  },
  'shoppings e varejo': {
    publico: 'shoppings e lojas',
    dor: 'garantir lojas e corredores impecáveis em horários de grande movimento, com uma equipe que não para quando alguém falta',
    servicos: ['Limpeza e Conservação', 'Limpeza de Vidros e Fachadas', 'Recepção'],
  },
  'educacao': {
    publico: 'escolas e faculdades',
    dor: 'oferecer salas, banheiros e áreas de convivência limpos e seguros para alunos e famílias, com controle de acesso na entrada',
    servicos: ['Limpeza e Conservação', 'Portaria', 'Jardinagem e Paisagismo'],
  },
  'saude': {
    publico: 'clínicas, laboratórios e hospitais',
    dor: 'manter o rigor de higiene que a área da saúde exige, com equipe treinada e supervisão constante',
    servicos: ['Limpeza e Conservação', 'Recepção', 'Supervisão'],
  },
  'industrial': {
    publico: 'indústrias',
    dor: 'manter áreas operacionais e administrativas limpas e seguras, com equipe que segue as normas de segurança e usa os EPIs corretos',
    servicos: ['Limpeza e Conservação', 'Manutenção Predial', 'Limpeza Pós-Obra'],
  },
  'orgaos publicos': {
    publico: 'órgãos públicos',
    dor: 'contar com serviços contínuos, bem documentados e com supervisão, cumprindo o que o contrato exige',
    servicos: ['Limpeza e Conservação', 'Portaria', 'Recepção'],
  },
  'escritorios e empresas': {
    publico: 'empresas e escritórios',
    dor: 'ter um ambiente de trabalho limpo e bem cuidado, com recepção profissional, sem ocupar o tempo da sua equipe com isso',
    servicos: ['Limpeza e Conservação', 'Recepção', 'Manutenção Predial'],
  },
}

const TEXTO_PADRAO = {
  publico: 'empresas',
  dor: 'manter o ambiente limpo, seguro e bem cuidado, sem ocupar o tempo da sua equipe com contratação, faltas e encargos',
  servicos: ['Limpeza e Conservação', 'Portaria', 'Manutenção Predial'],
}

function personalizar(dados) {
  const primeiroNome = String(dados.nome || '').trim().split(/\s+/)[0] || ''
  const segmento = TEXTO_SEGMENTO[chaveTexto(dados.segmento)] || TEXTO_PADRAO
  return {
    primeiroNome: primeiroNome ? primeiroNome.charAt(0).toUpperCase() + primeiroNome.slice(1).toLowerCase() : '',
    empresa: String(dados.empresa || '').trim(),
    cidade: String(dados.cidade || '').trim(),
    servico: String(dados.servico || '').trim(),
    frase: String(dados.frase || '').trim(),
    segmento: segmento,
  }
}

// ---------------------------------------------------------------- textos da sequência

function emailApresentacao(c) {
  const ola = c.primeiroNome ? 'Olá, ' + escapar(c.primeiroNome) + '!' : 'Olá!'
  // Sem artigo antes do nome ("o condomínio", "a escola"): funciona para qualquer empresa
  const naEmpresa = c.empresa ? 'para <b>' + escapar(c.empresa) + '</b>' : 'na sua empresa'
  const local = c.cidade ? ' em ' + escapar(c.cidade) : ' em São Luís e região'
  const servico = c.servico && c.servico !== 'Mais de um serviço'
    ? p('Pensamos especialmente em <b>' + escapar(c.servico) + '</b>, mas cuidamos de tudo em um só contrato.')
    : ''
  return {
    assunto: (c.empresa ? c.empresa + ': ' : '') + 'limpeza e facilities sem dor de cabeça',
    titulo: 'Prazer, somos a Serviscon',
    corpo:
      p(ola) +
      (c.frase ? p(escapar(c.frase)) : '') +
      p('Sou da <b>Serviscon</b>, empresa de terceirização de serviços que atende ' + escapar(c.segmento.publico) + local +
        ' há mais de 10 anos. Sabemos que o desafio é ' + escapar(c.segmento.dor) + '.') +
      p('Nós assumimos essa rotina ' + naEmpresa + ': equipe treinada, uniformes, materiais, equipamentos e ' +
        'supervisão constante, com <b>gestão completa</b> por nossa conta.') +
      servico +
      p('Posso preparar um <b>orçamento gratuito</b> e sem compromisso? É só responder este e-mail.'),
    botao: { texto: 'Falar pelo WhatsApp', link: WHATSAPP },
  }
}

function emailServicos(c) {
  const destaque = c.servico && c.servico !== 'Mais de um serviço' ? [c.servico] : c.segmento.servicos
  const ordenados = SERVICOS.slice().sort((a, b) =>
    (destaque.indexOf(a[0]) === -1 ? 1 : 0) - (destaque.indexOf(b[0]) === -1 ? 1 : 0))
  return {
    assunto: (c.empresa ? c.empresa + ': um' : 'Um') + ' só fornecedor para vários serviços',
    titulo: 'Um parceiro, vários serviços',
    corpo:
      p((c.primeiroNome ? escapar(c.primeiroNome) + ', você' : 'Você') +
        ' sabia que pode concentrar vários serviços em um só fornecedor? Menos contratos, menos dor de cabeça e uma equipe só cuidando de tudo. ' +
        'Para ' + escapar(c.segmento.publico) + ', os mais procurados estão no topo:') +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border-spacing:0 8px">' +
      ordenados.map(([nome, texto]) => {
        const principal = destaque.indexOf(nome) !== -1
        return '<tr><td style="background:' + (principal ? '#e8f0ff' : '#f5f8ff') + ';border-left:4px solid ' +
          (principal ? '#16a34a' : '#2563eb') + ';border-radius:8px;padding:12px 16px">' +
          '<b style="color:#14235c">' + nome + '</b><br><span style="color:#4a5568;font-size:14px">' + texto + '</span></td></tr>'
      }).join('') +
      '</table>',
    botao: { texto: 'Conhecer os serviços', link: SITE + '/#services' },
  }
}

function emailDiferenciais(c) {
  const numero = (valor, texto) =>
    '<td align="center" style="padding:16px 8px;background:#f5f8ff;border-radius:12px">' +
    '<div style="font-size:30px;font-weight:bold;color:#2563eb">' + valor + '</div>' +
    '<div style="font-size:13px;color:#4a5568;margin-top:4px">' + texto + '</div></td>'
  return {
    assunto: 'Por que ' + c.segmento.publico + ' escolhem a Serviscon',
    titulo: 'Resultado que aparece',
    corpo:
      p('Nossos clientes contam com uma equipe qualificada, gestão completa e supervisão constante. Na prática, isso significa:') +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border-spacing:8px 0;margin:8px 0 16px"><tr>' +
      numero('24h', 'resposta do orçamento') + numero('30 dias', 'implementação média') + numero('30%', 'economia média') +
      '</tr></table>' +
      p('Quer ver como ficaria' + (c.empresa ? ' para <b>' + escapar(c.empresa) + '</b>' : ' para a sua empresa') +
        '? Fazemos uma visita técnica e enviamos a proposta sem custo.'),
    botao: { texto: 'Pedir meu orçamento gratuito', link: SITE + '/#fale-conosco' },
  }
}

function emailUltimo(c) {
  return {
    assunto: 'Posso encerrar por aqui' + (c.primeiroNome ? ', ' + c.primeiroNome : '') + '?',
    titulo: 'Último contato',
    corpo:
      p((c.primeiroNome ? escapar(c.primeiroNome) + ', este' : 'Este') +
        ' é o meu último e-mail sobre o assunto. Se fizer sentido conversar sobre ' +
        (c.servico && c.servico !== 'Mais de um serviço' ? '<b>' + escapar(c.servico) + '</b>' : 'terceirização de serviços') +
        (c.empresa ? ' para <b>' + escapar(c.empresa) + '</b>' : '') + ', é só responder esta mensagem ou nos chamar no WhatsApp.') +
      p('Se não for o momento, tudo bem: estaremos por aqui quando precisar.'),
    botao: { texto: 'Quero falar com a Serviscon', link: WHATSAPP },
  }
}

function p(html) {
  return '<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#334155">' + html + '</p>'
}

function modelo(email, dados) {
  const empresa = String(dados.empresa || '').trim()
  return (
    '<div style="background:#eef2fb;padding:24px 12px;font-family:Arial,Helvetica,sans-serif">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden">' +
    '<tr><td style="background:#1e3a8a;padding:22px 32px"><img src="' + SITE + '/serviscon-logo.png" alt="Serviscon" width="150" style="display:block;border:0"></td></tr>' +
    '<tr><td style="padding:32px">' +
    '<h1 style="margin:0 0 20px;font-size:24px;color:#14235c">' + email.titulo + '</h1>' +
    email.corpo +
    '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 0"><tr><td style="background:#16a34a;border-radius:999px">' +
    '<a href="' + email.botao.link + '" style="display:inline-block;padding:14px 28px;color:#ffffff;font-weight:bold;font-size:16px;text-decoration:none">' +
    email.botao.texto + '</a></td></tr></table>' +
    '</td></tr>' +
    '<tr><td style="background:#f5f8ff;padding:20px 32px;font-size:12px;line-height:1.6;color:#64748b">' +
    '<b style="color:#14235c">Serviscon</b> · R. dos Timbós, 75-15 – Jardim Renascença, São Luís – MA<br>' +
    'WhatsApp (98) 98613-3076 · comercial@serviscon.com.br · <a href="' + SITE + '" style="color:#2563eb">landing.serviscon.com.br</a><br>' +
    'Você recebeu este e-mail porque acreditamos que os serviços da Serviscon podem ser úteis para ' +
    (empresa ? escapar(empresa) : 'a sua empresa') + '. ' +
    '<a href="' + linkDescadastro(dados.email) + '" style="color:#64748b">Não quero mais receber</a>.' +
    '</td></tr></table></div>'
  )
}

// ---------------------------------------------------------------- site: descadastro e painel

function tokenDescadastro(email) {
  const assinatura = Utilities.computeHmacSha256Signature('prospeccao:' + normalizarEmail(email), SEGREDO)
  return Utilities.base64EncodeWebSafe(assinatura).replace(/=+$/, '').slice(0, 24)
}

// O link abre landing.serviscon.com.br/descadastro, que pede um clique de confirmação
function linkDescadastro(email) {
  return SITE + '/descadastro?email=' + encodeURIComponent(normalizarEmail(email)) + '&t=' + tokenDescadastro(email)
}

/**
 * Conversa com o site: marca na planilha quem pediu descadastro, acrescenta à aba CONTATOS
 * as oportunidades aprovadas no painel e envia a foto atual da planilha para o painel
 * /admin/prospeccao. Roda a cada 10 minutos (enviando o 1º e-mail das linhas novas) e após cada envio.
 */
function sincronizar() {
  // Traz do site o que foi aprovado e já envia o 1º e-mail das linhas novas
  if (ENVIO_ATIVO) return enviarSequencia('novos')
  const lock = LockService.getScriptLock()
  lock.waitLock(30000)
  let adicionados = { emails: [], whatsapp: [] }
  try {
    adicionados = receberDoSite()
  } finally {
    lock.releaseLock()
  }
  trocarComSite(dadosDoPainel(), adicionados)
}

// Busca no site os descadastros, as oportunidades aprovadas e os envios de WhatsApp e aplica na planilha.
// Devolve os ids que já estão na planilha (e-mails na aba CONTATOS, WhatsApp na aba WHATSAPP),
// para o site tirá-los da fila.
function receberDoSite() {
  const dados = trocarComSite(null)
  aplicarDescadastros(dados.descadastros || [])
  return {
    removidos: removerContatos(dados.remover || []),
    emails: adicionarContatos(dados.novosContatos || []),
    whatsapp: adicionarWhatsapp(dados.whatsappEnviados || []),
  }
}

// Envia a foto do painel (ou nada) e as oportunidades já acrescentadas; devolve a resposta do site
function trocarComSite(painel, adicionados, extra) {
  const corpo = { secret: SEGREDO }
  if (painel) corpo.painel = painel
  // Junto com a foto do painel vão os envios recentes (na 1ª vez, o histórico inteiro) para o registro permanente
  const historicoCompleto = painel && PropertiesService.getDocumentProperties().getProperty('HISTORICO_NO_SITE') !== '1'
  if (painel) corpo.envios = enviosParaSite(historicoCompleto)
  if (painel) {
    try {
      protegerHistorico()
    } catch (erro) {
      console.warn('Não foi possível proteger as abas de histórico: ' + erro)
    }
  }
  if (extra) Object.keys(extra).forEach(chave => {
    corpo[chave] = extra[chave]
  })
  if (adicionados && adicionados.emails && adicionados.emails.length > 0) corpo.adicionados = adicionados.emails
  if (adicionados && adicionados.whatsapp && adicionados.whatsapp.length > 0) corpo.adicionadosWhatsapp = adicionados.whatsapp
  if (adicionados && adicionados.removidos && adicionados.removidos.length > 0) corpo.removidos = adicionados.removidos
  const resposta = UrlFetchApp.fetch(SITE + '/api/prospeccao/sync', {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(corpo),
    muteHttpExceptions: true,
  })
  const dados = JSON.parse(resposta.getContentText() || '{}')
  if (resposta.getResponseCode() !== 200 || !dados.ok) {
    throw new Error('O site recusou a sincronização (' + resposta.getResponseCode() + '): ' + (dados.error || 'confira o SEGREDO'))
  }
  if (historicoCompleto) PropertiesService.getDocumentProperties().setProperty('HISTORICO_NO_SITE', '1')
  return dados
}

/**
 * Linhas das abas ENVIOS e WHATSAPP no formato do registro permanente do site. Sem tudo,
 * manda só as últimas (o site ignora as que já tem): o que entrou desde a última sincronização.
 */
function enviosParaSite(tudo) {
  const linhas = []
  const ultimas = (aba, colunas) => {
    const total = aba.getLastRow() - 1
    if (total < 1) return []
    const quantas = tudo ? total : Math.min(total, 300)
    return aba.getRange(aba.getLastRow() - quantas + 1, 1, quantas, colunas).getValues()
  }
  ultimas(abaEnvios(), COLUNAS_ENVIOS.length).forEach(l => {
    linhas.push({
      canal: 'email',
      dataHora: dataHoraTexto(l[0]),
      empresa: texto(l[1]),
      nome: texto(l[2]),
      destino: normalizarEmail(l[3]),
      segmento: texto(l[4]),
      etapa: texto(l[5]),
      assunto: texto(l[6]),
      resultado: texto(l[7]),
    })
  })
  const zap = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_WHATSAPP)
  if (zap) {
    ultimas(zap, COLUNAS_WHATSAPP.length).forEach(l => {
      linhas.push({
        canal: 'whatsapp',
        dataHora: dataHoraTexto(l[0]),
        empresa: texto(l[1]),
        destino: texto(l[2]),
        segmento: texto(l[4]),
        assunto: texto(l[3]),
        resultado: 'Enviado',
      })
    })
  }
  return linhas.filter(l => l.dataHora && l.destino && l.resultado)
}

// Data da planilha (data de verdade ou texto) -> "dd/MM/aaaa HH:mm"
function dataHoraTexto(valor) {
  if (valor instanceof Date) return Utilities.formatDate(valor, FUSO, 'dd/MM/yyyy HH:mm')
  return String(valor || '').trim()
}

/** Aviso ao tentar apagar ou editar as abas de histórico (o script continua escrevendo nelas) */
function protegerHistorico() {
  ;[abaEnvios(), SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_WHATSAPP)].forEach(aba => {
    if (!aba || aba.getProtections(SpreadsheetApp.ProtectionType.SHEET).length > 0) return
    aba.protect().setDescription('Histórico da prospecção: não apague linhas, elas contam no relatório.').setWarningOnly(true)
  })
}

// ---------------------------------------------------------------- recuperação pelo Gmail

const ASSUNTOS_ETAPAS = [
  /limpeza e facilities sem dor de cabeça$/i,
  /só fornecedor para vários serviços$/i,
  /^Por que .+ escolhem a Serviscon$/i,
  /^Posso encerrar por aqui/i,
]

/**
 * Menu Prospecção → "Recuperar envios do Gmail": procura na caixa Enviados desta conta os
 * e-mails da sequência dos últimos 120 dias e
 * 1. guarda cada um no registro permanente do site (o relatório volta a contar);
 * 2. devolve à aba ENVIOS as linhas que tinham sido apagadas;
 * 3. devolve à aba CONTATOS quem recebeu e-mail mas não está mais lá, no ponto certo da sequência.
 * Pode rodar mais de uma vez: nada é repetido.
 */
function recuperarEnviosDoGmail() {
  const lock = LockService.getScriptLock()
  lock.waitLock(30000)
  let resumo
  try {
    resumo = recuperar()
  } finally {
    lock.releaseLock()
  }
  const mensagem = resumo.encontrados + ' e-mail(s) da sequência encontrados no Gmail. ' +
    resumo.linhasEnvios + ' linha(s) devolvida(s) à aba ENVIOS e ' + resumo.contatos + ' contato(s) à aba CONTATOS.'
  console.log(mensagem)
  try {
    SpreadsheetApp.getActiveSpreadsheet().toast(mensagem, 'Prospecção', 15)
  } catch (erro) {
    // rodando pelo editor
  }
  return resumo
}

function recuperar() {
  // 1. E-mails da sequência na caixa Enviados
  const achados = []
  const consulta = 'in:sent "podem ser úteis para" newer_than:120d -subject:"[TESTE"'
  for (let inicio = 0; inicio < 2000; inicio += 100) {
    const conversas = GmailApp.search(consulta, inicio, 100)
    conversas.forEach(conversa => {
      conversa.getMessages().forEach(msg => {
        const assunto = msg.getSubject()
        const etapa = ASSUNTOS_ETAPAS.findIndex(padrao => padrao.test(assunto)) + 1
        const para = (/[^\s<>,;"']+@[^\s<>,;"']+/.exec(msg.getTo() || '') || [''])[0].toLowerCase()
        if (!etapa || !para || para === normalizarEmail(REMETENTE)) return
        const empresa = etapa <= 2 && assunto.indexOf(': ') !== -1 ? assunto.slice(0, assunto.indexOf(': ')) : ''
        achados.push({ email: para, etapa: etapa, data: msg.getDate(), assunto: assunto, empresa: empresa })
      })
    })
    if (conversas.length < 100) break
  }
  achados.sort((a, b) => a.data - b.data)

  // 2. Linhas que faltam na aba ENVIOS (mesmo contato, etapa e dia)
  const envios = abaEnvios()
  const chave = (email, etapa, dia) => normalizarEmail(email) + '|' + etapa + '|' + dia
  const existentes = {}
  if (envios.getLastRow() > 1) {
    envios.getRange(2, 1, envios.getLastRow() - 1, COLUNAS_ENVIOS.length).getValues().forEach(l => {
      if (texto(l[7]) !== 'Enviado') return
      existentes[chave(l[3], Number(texto(l[5]).split('/')[0]) || 0, dataHoraTexto(l[0]).slice(0, 10))] = true
    })
  }

  const contatosAba = abaContatos()
  const colunas = colunasDoCabecalho(contatosAba)
  const naAba = {}
  contatosAba.getDataRange().getValues().slice(1).forEach(l => {
    const email = normalizarEmail(l[colunas.email])
    if (email) naAba[email] = true
  })

  // Dados que o painel conhece de quem sumiu da aba CONTATOS (empresa, nome, segmento...)
  const faltando = {}
  achados.forEach(a => {
    if (!naAba[a.email]) faltando[a.email] = true
  })
  const conhecidos = Object.keys(faltando).length
    ? trocarComSite(null, null, { consultar: Object.keys(faltando) }).contatosConhecidos || {}
    : {}

  const novasLinhas = []
  const registro = []
  achados.forEach(a => {
    const dataHora = Utilities.formatDate(a.data, FUSO, 'dd/MM/yyyy HH:mm')
    const info = conhecidos[a.email] || {}
    const empresa = info.empresa || a.empresa
    const linha = [dataHora, empresa, info.nome || '', a.email, info.segmento || '', a.etapa + '/' + SEQUENCIA.length, a.assunto, 'Enviado']
    registro.push({
      canal: 'email', dataHora: dataHora, empresa: empresa, nome: info.nome || '', destino: a.email,
      segmento: info.segmento || '', etapa: a.etapa + '/' + SEQUENCIA.length, assunto: a.assunto, resultado: 'Enviado',
    })
    const k = chave(a.email, a.etapa, dataHora.slice(0, 10))
    if (!existentes[k]) {
      existentes[k] = true
      novasLinhas.push(linha.map(seguro))
    }
  })
  if (novasLinhas.length > 0) {
    const destino = envios.getRange(envios.getLastRow() + 1, 1, novasLinhas.length, COLUNAS_ENVIOS.length)
    destino.setNumberFormat('@')
    destino.setValues(novasLinhas)
  }

  // 3. Contatos que receberam e-mail mas sumiram da aba CONTATOS, no ponto em que estavam
  const ultimo = {}
  achados.forEach(a => {
    if (faltando[a.email] && (!ultimo[a.email] || a.etapa >= ultimo[a.email].etapa)) ultimo[a.email] = a
  })
  const contatos = Object.keys(ultimo).map(email => {
    const a = ultimo[email]
    const info = conhecidos[email] || {}
    const linha = new Array(colunas.total).fill('')
    const seguinte = SEQUENCIA[a.etapa]
    linha[colunas.empresa] = seguro(info.empresa || a.empresa)
    linha[colunas.nome] = seguro(info.nome || '')
    linha[colunas.email] = seguro(email)
    linha[colunas.segmento] = seguro(info.segmento || '')
    linha[colunas.cidade] = seguro(info.cidade || '')
    linha[colunas.servico] = seguro(info.servico || '')
    linha[colunas.frase] = seguro(info.frase || '')
    linha[colunas.observacao] = 'Recuperado do Gmail em ' + Utilities.formatDate(new Date(), FUSO, 'dd/MM/yyyy')
    linha[colunas.status] = seguinte ? STATUS.ATIVA : STATUS.CONCLUIDA
    linha[colunas.enviados] = String(a.etapa)
    linha[colunas.ultimo] = Utilities.formatDate(a.data, FUSO, 'dd/MM/yyyy HH:mm')
    linha[colunas.proximo] = seguinte ? dataTexto(somarDias(a.data, seguinte.dia - SEQUENCIA[a.etapa - 1].dia)) : ''
    return linha
  })
  if (contatos.length > 0) {
    const destino = contatosAba.getRange(contatosAba.getLastRow() + 1, 1, contatos.length, colunas.total)
    destino.setNumberFormat('@')
    destino.setValues(contatos)
  }

  // 1. Registro permanente no site (o site ignora o que já tem)
  if (registro.length > 0) trocarComSite(null, null, { envios: registro, origemEnvios: 'gmail' })
  trocarComSite(dadosDoPainel(), null)

  return { encontrados: achados.length, linhasEnvios: novasLinhas.length, contatos: contatos.length }
}

// Contatos removidos no painel do site: apaga a linha da aba CONTATOS (de baixo para cima, para
// não trocar a numeração) e registra na aba ENVIOS. Devolve todos os e-mails, para o site tirá-los da fila.
function removerContatos(lista) {
  if (!lista || lista.length === 0) return []
  const remover = {}
  lista.forEach(email => {
    remover[normalizarEmail(email)] = true
  })
  const aba = abaContatos()
  const colunas = colunasDoCabecalho(aba)
  const valores = aba.getDataRange().getValues()
  for (let i = valores.length - 1; i >= 1; i--) {
    if (remover[normalizarEmail(valores[i][colunas.email])]) {
      registrar(lerLinha(valores[i], colunas), '', '', 'Removido pelo painel')
      aba.deleteRow(i + 1)
    }
  }
  return lista
}

// Oportunidades aprovadas no painel do site viram linhas novas na aba CONTATOS (STATUS vazio:
// o próximo envio começa a sequência). E-mail que já está na aba não é repetido.
function adicionarContatos(novos) {
  if (!novos || novos.length === 0) return []
  const aba = abaContatos()
  const colunas = colunasDoCabecalho(aba)
  const valores = aba.getDataRange().getValues()
  const existentes = {}
  for (let i = 1; i < valores.length; i++) {
    const email = normalizarEmail(valores[i][colunas.email])
    if (email) existentes[email] = true
  }

  const linhas = []
  const adicionados = []
  novos.forEach(novo => {
    const email = normalizarEmail(novo.email)
    adicionados.push(novo.id)
    if (!email || existentes[email]) return
    existentes[email] = true
    const linha = new Array(colunas.total).fill('')
    linha[colunas.empresa] = seguro(novo.empresa)
    linha[colunas.nome] = seguro(novo.nome || '')
    linha[colunas.email] = seguro(email)
    linha[colunas.segmento] = seguro(novo.segmento)
    linha[colunas.cidade] = seguro(novo.cidade)
    linha[colunas.servico] = seguro(novo.servico)
    linha[colunas.frase] = seguro(novo.frase || '')
    linha[colunas.observacao] = seguro(novo.observacao)
    linhas.push(linha)
  })

  if (linhas.length > 0) {
    aba.getRange(aba.getLastRow() + 1, 1, linhas.length, colunas.total).setValues(linhas)
  }
  return adicionados
}

// Envios de WhatsApp marcados no painel do site viram linhas na aba WHATSAPP, com STATUS "ENVIADO".
// O mesmo número não é repetido na aba; o site é avisado de todos os ids para tirá-los da fila.
function adicionarWhatsapp(enviados) {
  if (!enviados || enviados.length === 0) return []
  const aba = abaWhatsapp()
  const valores = aba.getDataRange().getValues()
  const existentes = {}
  for (let i = 1; i < valores.length; i++) {
    const numero = String(valores[i][2] || '').replace(/\D/g, '')
    if (numero) existentes[numero] = true
  }

  const linhas = []
  const adicionados = []
  enviados.forEach(item => {
    const numero = String(item.whatsapp || '').replace(/\D/g, '')
    adicionados.push(item.id)
    if (!numero || existentes[numero]) return
    existentes[numero] = true
    linhas.push([
      dataDoSite(item.enviadoEm),
      seguro(item.empresa),
      seguro(formatarWhatsapp(numero)),
      seguro(item.cargo),
      seguro(item.segmento),
      seguro(item.servico),
      seguro(item.link),
      seguro(item.observacao),
      'ENVIADO',
    ])
  })

  if (linhas.length > 0) {
    aba.getRange(aba.getLastRow() + 1, 1, linhas.length, COLUNAS_WHATSAPP.length).setValues(linhas)
  }
  return adicionados
}

// "5598999990000" -> "(98) 99999-0000"
function formatarWhatsapp(numero) {
  const local = numero.replace(/^55/, '')
  return local.length === 11
    ? '(' + local.slice(0, 2) + ') ' + local.slice(2, 7) + '-' + local.slice(7)
    : local.length === 10
      ? '(' + local.slice(0, 2) + ') ' + local.slice(2, 6) + '-' + local.slice(6)
      : numero
}

// "2026-12-16 14:05:00" (UTC, como o site guarda) -> "16/12/2026 11:05" no fuso da planilha
function dataDoSite(valor) {
  const data = new Date(String(valor || '').replace(' ', 'T') + 'Z')
  return isNaN(data.getTime()) ? '' : Utilities.formatDate(data, FUSO, 'dd/MM/yyyy HH:mm')
}

function aplicarDescadastros(lista) {
  if (!lista || lista.length === 0) return
  const descadastrados = {}
  lista.forEach(email => {
    descadastrados[normalizarEmail(email)] = true
  })
  const aba = abaContatos()
  const colunas = colunasDoCabecalho(aba)
  const valores = aba.getDataRange().getValues()
  for (let i = 1; i < valores.length; i++) {
    const email = normalizarEmail(valores[i][colunas.email])
    if (descadastrados[email] && String(valores[i][colunas.status]).trim() !== STATUS.DESCADASTRADO) {
      marcar(aba, colunas, i + 1, STATUS.DESCADASTRADO)
      registrar(lerLinha(valores[i], colunas), '', '', 'Descadastrou-se')
    }
  }
}

function dadosDoPainel() {
  const contatosAba = abaContatos()
  const colunas = colunasDoCabecalho(contatosAba)
  const valores = contatosAba.getDataRange().getValues()
  const contatos = []
  for (let i = 1; i < valores.length; i++) {
    const dados = lerLinha(valores[i], colunas)
    if (!dados.email && !dados.empresa && !dados.nome) continue
    contatos.push({
      linha: i + 1,
      empresa: dados.empresa,
      nome: dados.nome,
      email: dados.email,
      segmento: dados.segmento,
      cidade: dados.cidade,
      servico: dados.servico,
      status: dados.status || 'Aguardando 1º envio',
      enviados: Number(dados.enviados) || 0,
      ultimo: texto(valores[i][colunas.ultimo]),
      proximo: texto(valores[i][colunas.proximo]),
    })
  }

  const enviosAba = abaEnvios()
  const totalEnvios = Math.max(0, enviosAba.getLastRow() - 1)
  const quantos = Math.min(totalEnvios, 2000)
  const envios = quantos === 0 ? [] : enviosAba
    .getRange(enviosAba.getLastRow() - quantos + 1, 1, quantos, COLUNAS_ENVIOS.length)
    .getValues()
    .reverse()
    .map(linha => ({
      dataHora: texto(linha[0]),
      empresa: texto(linha[1]),
      nome: texto(linha[2]),
      email: texto(linha[3]),
      segmento: texto(linha[4]),
      etapa: texto(linha[5]),
      assunto: texto(linha[6]),
      resultado: texto(linha[7]),
    }))

  const totalEnviados = totalEnvios === 0 ? 0 : enviosAba
    .getRange(2, COLUNAS_ENVIOS.length, totalEnvios, 1)
    .getValues()
    .filter(linha => texto(linha[0]) === 'Enviado').length

  return {
    totalEnviados: totalEnviados,
    geradoEm: Utilities.formatDate(new Date(), FUSO, 'dd/MM/yyyy HH:mm'),
    planilha: SpreadsheetApp.getActiveSpreadsheet().getUrl(),
    remetente: REMETENTE,
    limiteDiario: LIMITE_DIARIO,
    enviadosHoje: enviadosHoje(),
    totalSequencia: SEQUENCIA.length,
    totalEnvios: totalEnvios,
    contatos: contatos,
    envios: envios,
    relatorio: relatorioMensal(),
  }
}

// Nome curto de cada e-mail da sequência, para o relatório do painel
const NOMES_ETAPAS = ['Apresentação', 'Serviços', 'Diferenciais', 'Último contato']

/**
 * Totais por mês de todo o histórico (abas ENVIOS e WHATSAPP), para o relatório do painel:
 * e-mails enviados (por e-mail da sequência e por segmento), contatos alcançados, novos contatos,
 * respostas, devoluções, descadastros, remoções, falhas e mensagens de WhatsApp.
 */
function relatorioMensal() {
  const meses = {}
  const mes = chave => {
    meses[chave] = meses[chave] || {
      enviados: 0,
      contatosAlcancados: 0,
      novosContatos: 0,
      porEtapa: {},
      porSegmento: {},
      respostas: 0,
      devolvidos: 0,
      descadastros: 0,
      removidos: 0,
      falhas: 0,
      whatsapp: 0,
    }
    return meses[chave]
  }
  const alcancados = {}
  const mesesPorEmail = {} // e-mail -> meses em que recebeu e-mail (para contar contatos diferentes em qualquer período)

  const envios = abaEnvios()
  if (envios.getLastRow() > 1) {
    envios.getRange(2, 1, envios.getLastRow() - 1, COLUNAS_ENVIOS.length).getValues().forEach(linha => {
      const chave = chaveMes(linha[0])
      if (!chave) return
      const m = mes(chave)
      const resultado = texto(linha[7])
      if (resultado === 'Enviado') {
        m.enviados++
        const etapa = Number(texto(linha[5]).split('/')[0]) || 0
        const nome = NOMES_ETAPAS[etapa - 1] || 'E-mail ' + etapa
        m.porEtapa[nome] = (m.porEtapa[nome] || 0) + 1
        if (etapa === 1) m.novosContatos++
        const segmento = texto(linha[4]) || 'Sem segmento'
        m.porSegmento[segmento] = (m.porSegmento[segmento] || 0) + 1
        const email = normalizarEmail(linha[3])
        alcancados[chave] = alcancados[chave] || {}
        if (email && !alcancados[chave][email]) {
          alcancados[chave][email] = true
          m.contatosAlcancados++
          mesesPorEmail[email] = mesesPorEmail[email] || []
          mesesPorEmail[email].push(chave)
        }
      } else if (resultado.indexOf('Respondeu') === 0) m.respostas++
      else if (resultado.indexOf('E-mail voltou') === 0) m.devolvidos++
      else if (resultado === 'Descadastrou-se') m.descadastros++
      else if (resultado === 'Removido pelo painel') m.removidos++
      else if (resultado.indexOf('Falhou') === 0) m.falhas++
    })
  }

  const zap = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_WHATSAPP)
  if (zap && zap.getLastRow() > 1) {
    zap.getRange(2, 1, zap.getLastRow() - 1, 1).getValues().forEach(linha => {
      const chave = chaveMes(linha[0])
      if (chave) mes(chave).whatsapp++
    })
  }

  // Só os meses de cada contato, sem o e-mail
  const alcance = Object.keys(mesesPorEmail).map(email => mesesPorEmail[email])
  return { etapas: NOMES_ETAPAS, meses: meses, alcance: alcance }
}

// Data da planilha (data de verdade, "dd/MM/aaaa HH:mm" ou "aaaa-MM-dd") -> "aaaa-MM"
function chaveMes(valor) {
  if (valor instanceof Date) return Utilities.formatDate(valor, FUSO, 'yyyy-MM')
  const textoData = String(valor || '').trim()
  let partes = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(textoData)
  if (partes) return partes[3] + '-' + partes[2]
  partes = /^(\d{4})-(\d{2})/.exec(textoData)
  return partes ? partes[1] + '-' + partes[2] : ''
}

// ---------------------------------------------------------------- abas e registro

function abaContatos() {
  const planilha = SpreadsheetApp.getActiveSpreadsheet()
  return planilha.getSheetByName(ABA_CONTATOS) || planilha.getSheets()[0]
}

function abaEnvios() {
  const planilha = SpreadsheetApp.getActiveSpreadsheet()
  let aba = planilha.getSheetByName(ABA_ENVIOS)
  if (!aba) {
    aba = planilha.insertSheet(ABA_ENVIOS)
    aba.getRange(1, 1, 1, COLUNAS_ENVIOS.length)
      .setValues([COLUNAS_ENVIOS])
      .setFontWeight('bold')
      .setBackground('#1e3a8a')
      .setFontColor('#ffffff')
    aba.setFrozenRows(1)
  }
  return aba
}

function abaWhatsapp() {
  const planilha = SpreadsheetApp.getActiveSpreadsheet()
  let aba = planilha.getSheetByName(ABA_WHATSAPP)
  if (!aba) {
    aba = planilha.insertSheet(ABA_WHATSAPP)
    aba.getRange(1, 1, 1, COLUNAS_WHATSAPP.length)
      .setValues([COLUNAS_WHATSAPP])
      .setFontWeight('bold')
      .setBackground('#166534')
      .setFontColor('#ffffff')
    aba.setFrozenRows(1)
  }
  return aba
}

/** Uma linha na aba ENVIOS para cada e-mail enviado (ou evento importante do contato). */
function registrar(dados, etapa, assunto, resultado) {
  const linha = [
    Utilities.formatDate(new Date(), FUSO, 'dd/MM/yyyy HH:mm'),
    dados.empresa || '',
    dados.nome || '',
    dados.email || '',
    dados.segmento || '',
    etapa ? etapa + '/' + SEQUENCIA.length : '',
    assunto || '',
    resultado,
  ].map(seguro)
  const aba = abaEnvios()
  const destino = aba.getRange(aba.getLastRow() + 1, 1, 1, linha.length)
  destino.setNumberFormat('@')
  destino.setValues([linha])
}

function enviadosHoje() {
  const aba = abaEnvios()
  if (aba.getLastRow() < 2) return 0
  const hoje = Utilities.formatDate(new Date(), FUSO, 'dd/MM/yyyy')
  // Os envios ficam em ordem: basta olhar as últimas linhas
  const quantas = Math.min(aba.getLastRow() - 1, 500)
  const valores = aba.getRange(aba.getLastRow() - quantas + 1, 1, quantas, COLUNAS_ENVIOS.length).getValues()
  return valores.filter(linha => texto(linha[0]).indexOf(hoje) === 0 && texto(linha[7]) === 'Enviado').length
}

function lerLinha(linha, colunas) {
  const dados = {}
  CAMPOS.forEach(campo => {
    dados[campo.chave] = texto(linha[colunas[campo.chave]])
  })
  return dados
}

// ---------------------------------------------------------------- utilitários

function texto(valor) {
  if (valor instanceof Date) return Utilities.formatDate(valor, FUSO, 'yyyy-MM-dd')
  return String(valor == null ? '' : valor).trim()
}

function escapar(valor) {
  return String(valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function normalizarEmail(email) {
  return String(email || '').trim().toLowerCase()
}

function emailValido(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim())
}

function dataTexto(data) {
  return Utilities.formatDate(data, FUSO, 'yyyy-MM-dd')
}

function somarDias(data, dias) {
  return new Date(data.getTime() + dias * 24 * 60 * 60 * 1000)
}

// "Condomínios" e "condominios " viram a mesma chave
function chaveTexto(valor) {
  return String(valor || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

// Índice (0-based) da coluna de cada campo; cria no cabeçalho as que faltarem
function colunasDoCabecalho(aba) {
  const ultimaColuna = aba.getLastColumn()
  const titulos = ultimaColuna > 0 ? aba.getRange(1, 1, 1, ultimaColuna).getValues()[0].map(normalizar) : []
  while (titulos.length > 0 && titulos[titulos.length - 1] === '') titulos.pop()

  const colunas = {}
  CAMPOS.forEach(campo => {
    const indice = titulos.findIndex(titulo => campo.aceitos.map(normalizar).indexOf(titulo) !== -1)
    if (indice !== -1) {
      colunas[campo.chave] = indice
    } else {
      titulos.push(normalizar(campo.nova))
      colunas[campo.chave] = titulos.length - 1
      aba.getRange(1, titulos.length).setValue(campo.nova).setFontWeight('bold')
    }
  })
  colunas.total = titulos.length
  return colunas
}

function normalizar(valor) {
  return String(valor || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
}

function seguro(valor) {
  const valorTexto = String(valor == null ? '' : valor)
  return /^[=+\-@]/.test(valorTexto) ? "'" + valorTexto : valorTexto
}

