import * as r from "./regras.js";
import { lerPlanilha } from "./planilha.js";
import { ler, gravar, embaralhar, confere } from "./guardar.js";
import { montarBackup } from "./backup.js";
import * as cofre from "./cofre.js";
import * as telas from "./telas.js";
import { mudar } from "./operacoes.js";
import * as investir from "./contratos_telas.js";
import * as grafico from "./evolucao.js";
import * as futuro from "./simulador.js";
import * as duvidas from "./ajuda.js";
import * as cadastro from "./cadastros_telas.js";
import { salvarConta } from "./cadastros.js";
import { codigo } from "./contratos.js";

const VERSAO = "2.4";
const tela = document.getElementById("tela");
const nav = document.getElementById("barra");
const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
let dados = null, mes = null, aba = "inicio", ultimoBackup = null, temCodigo = false, sub = null, mudouDesde = "";
const pilha = [];
let filtroReceber = "";   // vazio: abre em Hoje, ou em A receber quando hoje não há nada
const extratoEstado = { naBarra: true };   // o extrato da barra de baixo não tem Voltar

const dinheiro = v => (v < 0 ? "− " : "") + Math.abs(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nomeDoMes = m => `${MESES[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
const diaMes = d => d ? `${d.slice(8)}/${d.slice(5, 7)}` : "";
const hoje = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const seguro = t => String(t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = s => tela.querySelector(s);

function mostrar(html) { tela.innerHTML = html; }

// ---------------------------------------------------------------- código
// teclado próprio: abre pronto, sem esperar o do aparelho
const teclado = () => `<div class="teclado">${[1, 2, 3, 4, 5, 6, 7, 8, 9, "", 0, "apagar"].map(k => k === "" ? "<span></span>"
  : `<button type="button" data-tecla="${k}"${k === "apagar" ? ' aria-label="Apagar"' : ""}>${k === "apagar" ? "⌫" : k}</button>`).join("")}</div>`;
// teclado de verdade também vale (no computador)
let teclar = null;
document.addEventListener("keydown", e => {
  if (!teclar || !$(".teclado")) return;
  if (/^[0-9]$/.test(e.key)) teclar(e.key);
  else if (e.key === "Backspace") teclar("apagar");
});

function pedirCodigo(titulo, aoCompletar, extra = "", tam = 6) {
  mostrar(`<div class="centro codigo"><div>
    <img src="icones/icone-180.png" alt="" width="76" height="76"><b>${titulo}</b>
    <div class="marcas" role="status">${"<span></span>".repeat(tam)}</div>
    <button type="button" class="ligacao" id="ver" aria-pressed="false">Ver o código</button>
    <p class="aviso" role="alert"></p>${teclado()}${extra}</div></div>`);
  const marcas = tela.querySelectorAll(".marcas span"), caixa = $(".marcas");
  let digitado = "", aVista = false, ocupado = false;
  const pintar = () => {
    marcas.forEach((m, i) => { m.className = i < digitado.length ? "cheia" : ""; m.textContent = aVista && i < digitado.length ? digitado[i] : ""; });
    caixa.classList.toggle("avista", aVista);
    caixa.setAttribute("aria-label", `${digitado.length} de ${tam} números`);
  };
  $("#ver").addEventListener("click", () => {
    aVista = !aVista;
    $("#ver").textContent = aVista ? "Esconder o código" : "Ver o código";
    $("#ver").setAttribute("aria-pressed", aVista);
    pintar();
  });
  teclar = async k => {
    if (ocupado) return;
    if (k === "apagar") digitado = digitado.slice(0, -1);
    else if (digitado.length < tam) digitado += k;
    $(".aviso").textContent = "";
    pintar();
    if (digitado.length < tam) return;
    ocupado = true;
    const erro = await aoCompletar(digitado);
    if (erro && caixa.isConnected) {
      digitado = "";
      ocupado = false;
      pintar();
      $(".aviso").textContent = erro;
    }
  };
  tela.querySelectorAll("[data-tecla]").forEach(b => b.addEventListener("click", () => teclar(b.dataset.tecla)));
  pintar();
}

const botaoCancelar = `<button type="button" class="ligacao contorno" id="cancelar">Cancelar</button>`;
const ligarCancelar = cancelar => cancelar && $("#cancelar").addEventListener("click", cancelar);

// Dois animais de estimação recuperam o código de abrir e a senha do backup.
// Só a primeira letra de cada nome fica à vista; o nome inteiro é guardado embaralhado.
const nomeLimpo = v => r.semAcento(v).trim();
const camposDosAnimais = () => [1, 2].map(n => `<div class="campo"><label for="animal${n}">${n}º animal</label><input id="animal${n}" type="text" autocomplete="off" placeholder="nome"></div>`).join("");
const lerAnimais = onde => [1, 2].map(n => onde.querySelector(`#animal${n}`).value.trim());
const conferirNomes = nomes => nomes.some(n => nomeLimpo(n).length < 2) ? "Escreva o nome dos dois animais." : "";
async function guardarAnimais(nomes) {
  await gravar("animais", { erros: 0, espera: 0, nomes: await Promise.all(nomes.map(async n => ({ letra: n[0].toUpperCase(), hash: await embaralhar(nomeLimpo(n)) }))) });
}
/** A linha de cada nome, já com a primeira letra para completar. */
const completarAnimais = guardado => '<p class="leve">Complete o nome dos seus dois animais de estimação.</p>' + guardado.nomes.map((a, i) =>
  `<p class="pista">${seguro(a.letra)} _ _ _ _ _ _</p><div class="campo"><label for="animal${i + 1}">${i + 1}º animal</label><input id="animal${i + 1}" type="text" autocomplete="off" value="${seguro(a.letra)}"></div>`).join("");
/** Devolve a mensagem de erro, ou "" quando os dois conferem. */
async function errouAnimais(nomes) {
  const g = await ler("animais");
  if (Date.now() < g.espera) return "Espere um minuto.";
  const certos = await Promise.all(nomes.map((n, i) => confere(nomeLimpo(n), g.nomes[i].hash)));
  const erros = certos.every(Boolean) ? 0 : g.erros + 1;
  await gravar("animais", { ...g, erros: erros % 5, espera: erros >= 5 ? Date.now() + 60000 : 0 });
  return erros ? "Não confere." : "";
}

function criarCodigo(depois, cancelar, erro = "", tam = 6) {
  const extra = cancelar ? botaoCancelar : "";
  const escolha = `<div class="tamanho">${[6, 8].map(n =>
    `<button type="button" data-tam="${n}" aria-pressed="${n === tam}">${n} números</button>`).join("")}</div>`;
  pedirCodigo(`Crie um código de ${tam} números`, async primeiro => {
    pedirCodigo("Digite o código de novo", async segundo => {
      if (segundo !== primeiro) return criarCodigo(depois, cancelar, "Os dois não são iguais.", tam);
      pedirAnimal(primeiro, depois, cancelar);
    }, extra, tam);
    ligarCancelar(cancelar);
  }, escolha + extra, tam);
  ligarCancelar(cancelar);
  tela.querySelectorAll(".tamanho button").forEach(b =>
    b.addEventListener("click", () => criarCodigo(depois, cancelar, "", Number(b.dataset.tam))));
  $(".aviso").textContent = erro;
}

async function pedirAnimal(codigo, depois, cancelar) {
  const guardar = async () => {
    await gravar("senha", { codigo: await embaralhar(codigo), tam: codigo.length, erros: 0, espera: 0 });
    temCodigo = true;
    depois();
  };
  // quem já cadastrou os animais na senha do backup não precisa repetir
  if (await ler("animais")) return guardar();
  mostrar(`<div class="centro alto"><form class="cartao"><b>Se esquecer o código</b>
    <p class="leve">O nome de dois animais de estimação.</p>${camposDosAnimais()}
    <p class="aviso" role="alert"></p><button class="principal">Guardar</button>${cancelar ? botaoCancelar : ""}</form></div>`);
  ligarCancelar(cancelar);
  $("#animal1").focus();
  $("form").addEventListener("submit", async e => {
    e.preventDefault();
    const nomes = lerAnimais(tela), erro = conferirNomes(nomes);
    if (erro) { $(".aviso").textContent = erro; return; }
    await guardarAnimais(nomes);
    await guardar();
  });
}

/** Confere o código atual. Devolve a mensagem de erro, ou chama depois(). */
async function exigirCodigo(titulo, depois, cancelar) {
  const tam = (await ler("senha")).tam || 6;
  pedirCodigo(titulo, async digitado => {
    const s = await ler("senha");
    if (Date.now() < s.espera) return `Espere ${Math.ceil((s.espera - Date.now()) / 1000)} segundos.`;
    if (await confere(digitado, s.codigo)) {
      await gravar("senha", { ...s, erros: 0 });
      depois();
      return;
    }
    const erros = s.erros + 1;
    await gravar("senha", { ...s, erros: erros % 5, espera: erros >= 5 ? Date.now() + 60000 : 0 });
    return erros >= 5 ? "Muitas tentativas. Espere 60 segundos." : "Código errado.";
  }, `<button class="ligacao" id="esqueci">Esqueci o código</button>${cancelar ? botaoCancelar : ""}`, tam);
  $("#esqueci").addEventListener("click", () => esqueci(depois === abrirDados ? entrar : cancelar));
  ligarCancelar(cancelar);
}

// o código vem desligado; quem quiser liga em Mais
async function entrar() {
  temCodigo = Boolean(await ler("senha"));
  if (!temCodigo) return abrirDados();
  exigirCodigo("Digite o código", abrirDados);
}

async function esqueci(voltar) {
  const animais = await ler("animais");
  // código criado antes dos dois nomes: continua valendo a pergunta de um animal só
  mostrar(`<div class="centro alto"><form class="cartao"><b>Esqueci o código</b>
    ${animais ? completarAnimais(animais) : '<label for="animal">Nome do seu animal de estimação</label><input id="animal" type="text" autocomplete="off">'}
    <p class="aviso" role="alert"></p><button class="principal">Conferir</button>
    <button type="button" class="ligacao" id="voltar">Voltar</button></form></div>`);
  $("#voltar").addEventListener("click", voltar);
  const novo = () => criarCodigo(dados ? desenhar : abrirDados);
  $("form").addEventListener("submit", async e => {
    e.preventDefault();
    if (animais) {
      const erro = await errouAnimais(lerAnimais(tela));
      if (erro) $(".aviso").textContent = erro; else novo();
      return;
    }
    const s = await ler("senha");
    if (Date.now() < s.espera) { $(".aviso").textContent = "Espere um minuto."; return; }
    if (await confere(r.semAcento($("#animal").value), s.animal)) return novo();
    const erros = s.erros + 1;
    await gravar("senha", { ...s, erros: erros % 5, espera: erros >= 5 ? Date.now() + 60000 : 0 });
    $(".aviso").textContent = "Não confere.";
  });
}


// ---------------------------------------------------------------- dados
const CATEGORIAS = [["Recebimentos", "Juros", "Entrada"], ["Recebimentos", "Capital devolvido", "Entrada"], ["Recebimentos", "Outras entradas", "Entrada"],
  ["Despesas", "Casa", "Saída"], ["Despesas", "Contas do mês", "Saída"], ["Despesas", "Outras saídas", "Saída"]];

function dadosVazios() {
  const t = Object.fromEntries(Object.keys(r.ABAS).map(nome => [nome, []]));
  t["Categorias"] = CATEGORIAS.map(([grupo, nome, tipo]) => ({ "Grupo": grupo, "Categoria": nome, "Tipo": tipo, "Fixo": false }));
  return t;
}

const campoDeArquivo = `<label class="ligacao">Já tenho um backup<input id="arquivo" type="file" accept=".xlsx" hidden></label>`;

function ligarArquivo() {
  $("#arquivo").addEventListener("change", async e => {
    const arquivo = e.target.files[0];
    if (!arquivo) return;
    if (dados && !confirm("A planilha escolhida vai substituir os dados do celular. Continuar?")) return;
    const aviso = $(".aviso");
    aviso.textContent = "Lendo a planilha...";
    try {
      let conteudo = await arquivo.arrayBuffer(), usada = null;
      if (cofre.temSenha(conteudo)) {
        usada = await pedirSenhaDoArquivo(conteudo);
        if (!usada) { aviso.textContent = ""; e.target.value = ""; return; }
        conteudo = usada.conteudo;
      }
      const novos = r.montarDados(await lerPlanilha(conteudo));
      await gravar("dados", novos);
      // celular novo: a senha do arquivo passa a valer para os próximos backups
      if (usada && !await ler("senhaBackup")) await gravar("senhaBackup", { senha: usada.senha });
      dados = novos;
      // o que veio de uma planilha já está guardado nela
      await marcarMudanca("");
      await atualizar();
      mes = r.mesDe(hoje());
      trocarAba("inicio");
    } catch (erro) { aviso.textContent = erro.message; e.target.value = ""; }
  });
}

function primeiroBanco() {
  mostrar(`<div class="centro alto"><form class="cartao"><img src="icones/icone-180.png" alt="" width="76" height="76"><b class="bloco">Seu primeiro banco</b>
    <label for="nome">Nome do banco</label><input id="nome" type="text" autocomplete="off">
    <label for="base">Saldo de hoje</label><input id="base" type="text" inputmode="decimal" placeholder="0,00" autocomplete="off">
    <p class="aviso" role="alert"></p><button class="principal">Começar</button>${campoDeArquivo}</form></div>`);
  ligarArquivo();
  $("form").addEventListener("submit", async e => {
    e.preventDefault();
    const novos = dadosVazios();
    try { salvarConta(novos, null, { nome: $("#nome").value, base: $("#base").value }); }
    catch (erro) { $(".aviso").textContent = erro.message; return; }
    await gravar("dados", novos);
    dados = novos;
    await marcarMudanca(hoje());
    desenhar();
  });
}

async function abrirDados() {
  dados = await ler("dados") || null;
  ultimoBackup = await ler("backup") || null;
  mudouDesde = await ler("mudouDesde") || "";
  mes = r.mesDe(hoje());
  if (!dados) return primeiroBanco();
  await atualizar();
  desenhar();
}

// parcelas de contrato que entram sozinhas
async function atualizar() {
  try {
    const [novos] = mudar(dados, () => {}, hoje());
    if (JSON.stringify(novos) === JSON.stringify(dados)) return;
    await gravar("dados", novos);
    dados = novos;
  } catch (e) { console.error(e); }
}

/** Dia da primeira mudança depois do último backup; vazio quando está tudo guardado. */
async function marcarMudanca(dia) {
  mudouDesde = dia;
  await gravar("mudouDesde", dia);
}
const DIAS_SEM_BACKUP = 7;

// ---------------------------------------------------------------- início
/** O que há para receber no mês: um quadro por parcela, com juros e capital em linhas separadas. */
function aReceberNoMes() {
  const atual = r.mesDe(hoje()), grupos = new Map();
  for (const l of dados["Lançamentos"]) {
    if (l["Tipo"] !== "Entrada") continue;
    // o que ficou para trás aparece no mês de hoje; o atrasado recebido agora conta no mês em que entrou
    const antiga = l["Mês"] < mes && (l["Confirmado"] ? r.mesDe(l["Data pagamento"]) === mes : mes === atual);
    if (l["Mês"] !== mes && !antiga) continue;
    const parcela = l["Contrato"] && l["Parcela"];
    const chave = parcela ? `${l["Contrato"]}|${l["Parcela"]}` : `l${l["ID"]}`;
    const grupo = grupos.get(chave) || { l, data: l["Data"], linhas: new Map() };
    const recebido = l["Confirmado"] ? l["Data pagamento"] : null;
    const id = `${l["Parte"]}|${recebido}`;
    const x = grupo.linhas.get(id) || { parte: l["Parte"], data: l["Data"], recebido, valor: 0 };
    x.valor = r.centavos(x.valor + ((l["Confirmado"] ? l["Realizado"] : l["Orçado"]) || 0));
    grupo.linhas.set(id, x);
    grupos.set(chave, grupo);
  }
  // juros antes do capital; o que já entrou antes do que falta
  const ordem = x => `${x.parte === "Capital" ? 1 : 0}${x.recebido ? 0 : 1}`;
  return [...grupos.values()].map(g => ({ ...g, linhas: [...g.linhas.values()].sort((a, b) => ordem(a).localeCompare(ordem(b))) }))
    .sort((a, b) => (a.data || "9").localeCompare(b.data || "9"));
}

const nomeDoItem = ({ l }) => l["Contrato"]
  ? `${codigo(l["Contrato"])} · ${(dados["Contratos"].find(k => k["ID"] === l["Contrato"]) || {})["Nome"] || ""}${l["Parcela"] ? ` · parcela ${l["Parcela"]}` : " · capital"}`
  : l["Descrição"] || l["Categoria"];

// ---- as quatro opções da lista
const FILTROS = {
  "Hoje": x => !x.recebido && x.data === hoje(),
  "A receber": x => !x.recebido && !venceu(x) && x.data !== hoje(),
  "Pendências": x => !x.recebido && venceu(x),
  "Recebidos": x => Boolean(x.recebido),
  "Todos": () => true,
};
// os dois botões do alto levam para Juros e capital com um destes recortes
const RECORTES = { ...FILTROS, "Falta receber": x => !x.recebido };
const venceu = x => Boolean(x.data && x.data < hoje());
/** Só as linhas da opção escolhida; parcela sem nenhuma linha some. */
const filtroAtual = lista => filtroReceber || (filtrados(lista, "Hoje").length ? "Hoje" : "A receber");
const filtrados = (lista, filtro = filtroAtual(lista)) =>
  lista.map(g => ({ ...g, linhas: g.linhas.filter(RECORTES[filtro]) })).filter(g => g.linhas.length);

const somarLinhas = linhas => r.centavos(linhas.reduce((s, x) => s + x.valor, 0));
// o nome vai junto do valor; o que o contrato não tem fica em branco
const tresValores = linhas => `<span class="tres-valores">${["Juros", "Capital"].map(parte => {
  const delas = linhas.filter(x => x.parte === parte);
  return `<span>${delas.length ? `<small>${parte}</small> ${dinheiro(somarLinhas(delas))}` : ""}</span>`;
}).join("")}<span>${dinheiro(somarLinhas(linhas))}</span></span>`;

function situacao(grupo) {
  const abertas = grupo.linhas.filter(x => !x.recebido), dia = hoje();
  if (!abertas.length) {
    const ultimo = grupo.linhas.map(x => x.recebido).sort().pop();
    return ["feito", ultimo === grupo.data ? "✓ Recebido no dia" : `✓ Recebido em ${diaMes(ultimo)}`];
  }
  if (abertas.some(venceu)) {
    const atraso = Math.round((Date.parse(dia) - Date.parse(grupo.data)) / 86400000);
    return ["atrasado", `${atraso} ${atraso === 1 ? "dia" : "dias"} de atraso`];
  }
  return grupo.data === dia ? ["falta", "Vence hoje"] : ["espera", `Vence ${diaMes(grupo.data)}`];
}

/** Cada parcela em duas linhas: quem é, e juros, capital e total. */
function quadroDoItem(grupo, i) {
  const [classe, nome] = situacao(grupo);
  return `<button class="registro parcela ${classe}" data-receber="${i}" data-soma="${somarLinhas(grupo.linhas)}"><span class="cabeca"><b>${seguro(nomeDoItem(grupo))}</b><em class="selo ${classe}">${nome}</em></span>
    ${tresValores(grupo.linhas)}</button>`;
}

function listaDoMes(lista) {
  const atual = filtroAtual(lista), escolhidos = filtrados(lista, atual);
  const avisar = f => ["Hoje", "Pendências"].includes(f) ? filtrados(lista, f).length : 0;
  const barra = `<div class="segmentos" role="group" aria-label="O que mostrar">${Object.keys(FILTROS).map(f =>
    `<button type="button" data-filtro="${f}" aria-pressed="${f === atual}">${f}${avisar(f) ? `<i class="${f === "Hoje" ? "de-hoje" : ""}">${avisar(f)}</i>` : ""}</button>`).join("")}</div>`;
  const vazio = { "Hoje": "Nada vence hoje.", "A receber": "Nada a vencer neste mês.", "Pendências": "Nenhuma pendência.", "Recebidos": "Nada recebido neste mês.", "Todos": "Nada neste mês. Cadastre um contrato no botão +." }[atual];
  const linhas = escolhidos.flatMap(g => g.linhas);
  return `${barra}<section class="quadro tabela">${escolhidos.length ? escolhidos.map(quadroDoItem).join("") : `<p class="leve">${vazio}</p>`}</section>
    ${linhas.length ? `<section class="quadro total-da-lista"><b>Total · ${atual}</b>${tresValores(linhas)}</section>` : ""}`;
}

const ICONE_DE_BANCO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10l9-6 9 6M5 10v8M10 10v8M14 10v8M19 10v8M3 20h18"/></svg>';

// o olho esconde os valores do Início
const OLHO = "financeiro-olho";
let oculto = localStorage.getItem(OLHO) === "1";
const reservado = v => oculto ? "••••••" : dinheiro(v);
const DESENHO_DO_OLHO = '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>';

/** A mesma tabela do Início, para a tela Juros e capital. */
function recorteDoMes(filtro) {
  const escolhidos = filtrados(aReceberNoMes(), filtro), linhas = escolhidos.flatMap(g => g.linhas);
  const vazio = filtro === "Recebidos" ? "Nada recebido neste mês." : "Nada a receber neste mês.";
  return `<section class="quadro tabela">${escolhidos.length ? escolhidos.map(quadroDoItem).join("") : `<p class="leve">${vazio}</p>`}</section>
    ${linhas.length ? `<section class="quadro total-da-lista"><b>Total · ${filtro} em ${nomeDoMes(mes).split(" ")[0].toLowerCase()}</b>${tresValores(linhas)}</section>` : ""}`;
}

/** Esconde o que não é do nome procurado e refaz o total. */
function buscarNoRecorte(filtro, serve) {
  const lista = filtrados(aReceberNoMes(), filtro);
  const vale = lista.map(g => serve(nomeDoItem(g)));
  tela.querySelectorAll("[data-receber]").forEach((b, i) => { b.hidden = !vale[i]; });
  const total = tela.querySelector(".total-da-lista"), linhas = lista.filter((g, i) => vale[i]).flatMap(g => g.linhas);
  if (!total) return;
  total.hidden = !linhas.length;
  total.querySelector(".tres-valores").outerHTML = tresValores(linhas);
}

function ligarRecebimentos(filtro) {
  const lista = filtrados(aReceberNoMes(), filtro);
  tela.querySelectorAll("[data-receber]").forEach(b => b.addEventListener("click", () => {
    const { l } = lista[Number(b.dataset.receber)];
    if (l["Contrato"] && l["Parcela"]) return ir({ nome: "parcela", id: l["Contrato"], numero: l["Parcela"] });
    ir({ nome: "detalhe", id: l["ID"] });
  }));
}

function inicio() {
  const lista = aReceberNoMes();
  const linhas = lista.flatMap(g => g.linhas);
  const soma = itens => r.centavos(itens.reduce((s, x) => s + x.valor, 0));
  const recebido = soma(linhas.filter(x => x.recebido)), falta = soma(linhas.filter(x => !x.recebido));
  const atrasado = soma(linhas.filter(x => !x.recebido && x.data && x.data < hoje()));
  const dias = mudouDesde ? Math.round((Date.parse(hoje()) - Date.parse(mudouDesde)) / 86400000) : 0;
  return `${telas.topoDoMes(nomeDoMes(mes))}
    <main class="com-capa">
      <section class="capa">
        <div class="saldo-geral"><div id="ver-extrato" role="button"><p>Saldo nos bancos</p><b class="${r.saldoTotal(dados) < 0 && !oculto ? "sai" : ""}">${reservado(r.saldoTotal(dados))}</b></div>
          <button type="button" id="olho" aria-pressed="${oculto}" aria-label="${oculto ? "Mostrar" : "Esconder"} os valores"><svg viewBox="0 0 24 24" aria-hidden="true">${DESENHO_DO_OLHO}${oculto ? '<path d="M4 4l16 16"/>' : ""}</svg></button></div>
        <div class="resumo"><button type="button" data-recorte="Recebidos"><span>✓ Recebido ›</span><b>${reservado(recebido)}</b></button>
          <button type="button" data-recorte="Falta receber"><span>Falta receber ›</span><b>${reservado(falta)}</b>${atrasado && !oculto ? `<small>atrasado ${dinheiro(atrasado)}</small>` : ""}</button></div>
      </section>
      <section class="bancos">${r.contas(dados).map(c => {
        const v = r.saldo(dados, c);
        return `<button type="button" class="banco" data-banco="${seguro(c)}">${ICONE_DE_BANCO}<span>${seguro(c)}</span><b class="${v < 0 && !oculto ? "sai" : ""}">${reservado(v)}</b></button>`;
      }).join("")}</section>
      ${dias >= DIAS_SEM_BACKUP ? `<section class="quadro avisos"><button type="button" class="alerta amarelo" id="aviso-de-backup"><span>Mudanças há ${dias} dias sem backup</span><i>›</i></button></section>` : ""}
      ${temVersaoNova() ? '<section class="quadro avisos"><button type="button" class="alerta verde" id="aviso-de-versao"><span>Há uma versão nova: tocar para atualizar</span><i>›</i></button></section>' : ""}
      ${listaDoMes(lista)}
    </main>`;
}

function ligarInicio() {
  tela.querySelectorAll("[data-filtro]").forEach(b => b.addEventListener("click", () => { filtroReceber = b.dataset.filtro; desenhar(); }));
  $("#escolher-mes").addEventListener("click", () => telas.roleta(mes, m => { mes = m; desenhar(); }));
  $("#ver-extrato").addEventListener("click", () => { extratoEstado.conta = ""; trocarAba("extrato"); });
  tela.querySelectorAll("[data-banco]").forEach(b => b.addEventListener("click", () => { extratoEstado.conta = b.dataset.banco; trocarAba("extrato"); }));
  ligarRecebimentos(filtroAtual(aReceberNoMes()));
  $("#olho").addEventListener("click", () => { oculto = !oculto; localStorage.setItem(OLHO, oculto ? "1" : "0"); desenhar(); });
  tela.querySelectorAll("[data-recorte]").forEach(b => b.addEventListener("click", () => trocarAba("juros", b.dataset.recorte)));
  $("#aviso-de-backup")?.addEventListener("click", fazerBackup);
  $("#aviso-de-versao")?.addEventListener("click", atualizarApp);
}

// ---------------------------------------------------------------- backup, mais e configurações
const olhos = (id, rotulo) => `<div class="campo"><label for="${id}">${rotulo}</label><input id="${id}" type="password" autocomplete="off" autocapitalize="off" autocorrect="off"></div>`;
const verSenha = '<button type="button" class="ligacao" id="ver-senha">Mostrar o que digitei</button>';
const ligarVerSenha = fundo => fundo.querySelector("#ver-senha").addEventListener("click", () =>
  fundo.querySelectorAll('input[id^="senha"]').forEach(x => { x.type = x.type === "password" ? "text" : "password"; }));

/** Abre a planilha protegida; devolve null se a pessoa fechar. */
function pedirSenhaDoArquivo(arquivo) {
  const fundo = telas.folha(`<b>Senha do backup</b><p class="leve">Esta planilha está protegida.</p>${olhos("senha-arquivo", "Senha")}${verSenha}
    <p class="aviso" role="alert"></p><button type="button" class="principal" id="abrir">Abrir</button>
    <button type="button" class="ligacao" id="esqueci-senha">Esqueci a senha</button>`);
  ligarVerSenha(fundo);
  const campo = fundo.querySelector("#senha-arquivo"), aviso = fundo.querySelector(".aviso"), botao = fundo.querySelector("#abrir");
  campo.focus();
  fundo.querySelector("#esqueci-senha").addEventListener("click", () => { aviso.textContent = "Os nomes dos animais não abrem a planilha, só a senha dela. Se o app está no celular, crie outra senha em Mais → Senha do backup e faça um backup novo."; });
  return new Promise(pronto => {
    new MutationObserver((_, o) => { if (!fundo.isConnected) { o.disconnect(); pronto(null); } }).observe(tela, { childList: true, subtree: true });
    botao.addEventListener("click", async () => {
      if (!campo.value) return;
      botao.disabled = true;
      aviso.textContent = "Abrindo...";
      try {
        const conteudo = await cofre.abrir(arquivo, campo.value);
        pronto({ conteudo, senha: campo.value });
        fundo.remove();
      } catch (erro) { aviso.textContent = erro.message; botao.disabled = false; }
    });
  });
}

/** Cadastra ou troca a senha que protege os backups. Trocar pede a atual, ou os dois animais. */
async function senhaDoBackup(depois, conferido = false) {
  const atual = await ler("senhaBackup"), animais = await ler("animais");
  const pedeAtual = atual && !conferido;
  const fundo = telas.folha(`<b>${atual ? "Trocar a senha do backup" : "Criar a senha do backup"}</b>
    <p class="leve">${atual ? "Vale para os próximos backups. Os antigos continuam com a senha antiga." : "A planilha do backup só abre com ela."}</p>
    ${pedeAtual ? olhos("senha-atual", "Senha atual") : ""}${olhos("senha-nova", atual ? "Senha nova" : "Senha")}${olhos("senha-repetida", "Repita a senha")}
    <p class="leve">${animais ? "Animais de estimação: deixe em branco para manter os cadastrados." : "Para recuperar, escreva o nome de dois animais de estimação."}</p>
    ${camposDosAnimais()}${verSenha}
    <p class="aviso" role="alert"></p><button type="button" class="principal" id="guardar-senha">Guardar</button>
    ${pedeAtual ? '<button type="button" class="ligacao" id="esqueci-senha">Esqueci a senha</button>' : ""}`);
  ligarVerSenha(fundo);
  const valor = id => fundo.querySelector(id).value, aviso = fundo.querySelector(".aviso");
  fundo.querySelector("#esqueci-senha")?.addEventListener("click", () => {
    fundo.remove();
    // sem os animais cadastrados não há o que conferir
    if (animais) recuperarSenha(animais, depois); else senhaDoBackup(depois, true);
  });
  fundo.querySelector("#guardar-senha").addEventListener("click", async () => {
    const senha = valor("#senha-nova"), nomes = lerAnimais(fundo), mudaNomes = !animais || nomes.some(Boolean);
    if (pedeAtual && valor("#senha-atual") !== atual.senha) return aviso.textContent = "A senha atual não confere.";
    if (senha.length < 4) return aviso.textContent = "Use pelo menos 4 letras ou números.";
    if (senha !== valor("#senha-repetida")) return aviso.textContent = "As duas senhas não são iguais.";
    if (mudaNomes && conferirNomes(nomes)) return aviso.textContent = conferirNomes(nomes);
    if (mudaNomes) await guardarAnimais(nomes);
    await gravar("senhaBackup", { senha });
    fundo.remove();
    depois?.();
  });
}

function recuperarSenha(animais, depois) {
  const fundo = telas.folha(`<b>Esqueci a senha</b>${completarAnimais(animais)}
    <p class="aviso" role="alert"></p><button type="button" class="principal" id="conferir">Conferir</button>`);
  fundo.querySelector("#conferir").addEventListener("click", async () => {
    const erro = await errouAnimais(lerAnimais(fundo));
    if (erro) return fundo.querySelector(".aviso").textContent = erro;
    fundo.remove();
    senhaDoBackup(depois, true);
  });
}

async function fazerBackup() {
  const guardada = await ler("senhaBackup");
  if (!guardada) return senhaDoBackup(fazerBackup);
  const aviso = $("#aviso-backup"), dizer = texto => { if (aviso) aviso.textContent = texto; else if (texto && texto !== "Preparando...") alert(texto); };
  dizer("Preparando...");
  try {
    const planilha = await montarBackup(dados, hoje());
    const arquivo = new File([await cofre.proteger(await planilha.arrayBuffer(), guardada.senha)], planilha.name, { type: planilha.type });
    try { await enviar(arquivo); }
    catch (erro) {
      // o iPhone recusa compartilhar se o toque ficou para trás enquanto protegia: pede outro toque
      if (erro.name !== "NotAllowedError") throw erro;
      dizer("");
      return await new Promise((pronto, falhou) => {
        const fundo = telas.folha('<b>Backup pronto</b><p class="leve">A planilha já está com senha.</p><button type="button" class="principal" id="enviar">Enviar a planilha</button>');
        fundo.querySelector("#enviar").addEventListener("click", () => enviar(arquivo).then(() => { fundo.remove(); return guardado(); }).then(pronto, falhou));
      }).catch(e => dizer(e.name === "AbortError" ? "" : "Não consegui fazer o backup. Tente de novo."));
    }
    await guardado();
  } catch (erro) {
    // fechar a tela de compartilhar sem escolher não é erro
    dizer(erro.name === "AbortError" ? "" : "Não consegui fazer o backup. Tente de novo.");
  }
}

async function enviar(arquivo) {
  if (navigator.canShare?.({ files: [arquivo] })) return navigator.share({ files: [arquivo] });
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(arquivo), download: arquivo.name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

async function guardado() {
    ultimoBackup = hoje();
    await gravar("backup", ultimoBackup);
    await marcarMudanca("");
    desenhar();
}

const opcao = (id, nome, abaixo = "") => `<button class="opcao" id="${id}"><span>${nome}${abaixo ? `<small>${abaixo}</small>` : ""}</span><i>›</i></button>`;
const chave = (id, nome, ligada) => `<label class="opcao"><span>${nome}</span><input type="checkbox" id="${id}" role="switch" ${ligada ? "checked" : ""}></label>`;

function mais() {
  const escuro = document.documentElement.dataset.tema === "escuro";
  const ultimo = ultimoBackup ? `Último: ${diaMes(ultimoBackup)}/${ultimoBackup.slice(0, 4)}` : "Nenhum backup ainda.";
  return `<header class="topo"><span></span>Mais<span></span></header><main>
    <section class="quadro lista">${opcao("bancos", "Bancos")}${opcao("categorias", "Categorias")}${opcao("evolucao", "Evolução")}${opcao("simulador", "Simulador")}${opcao("encerrados", "Contratos encerrados")}${opcao("ajuda", "Ajuda", "Dúvidas sobre o app")}</section>
    <section class="quadro lista">${chave("escuro", "Modo escuro", escuro)}${chave("pedir", "Pedir código ao abrir", temCodigo)}
    ${temCodigo ? opcao("trocar", "Trocar código") : ""}</section>
    <section class="quadro lista">${opcao("backup", "Fazer backup", ultimo)}
    ${opcao("senha-backup", "Senha do backup", "Protege a planilha")}
    <label class="opcao"><span>Restaurar backup<small>A planilha escolhida substitui os dados do celular.</small></span><i>›</i><input id="arquivo" type="file" accept=".xlsx" hidden></label>
    <p class="aviso" id="aviso-backup" role="alert"></p></section>
    <section class="quadro lista"><div class="opcao"><span>Versão</span><span class="fim">${VERSAO}</span></div>
    ${registro ? opcao("procurar", "Procurar atualização") + '<p class="leve" id="resposta"></p>' : ""}</section></main>`;
}

function ligarMais() {
  ligarArquivo();
  $("#bancos").addEventListener("click", () => ir({ nome: "listaDe", que: "Contas" }));
  $("#categorias").addEventListener("click", () => ir({ nome: "listaDe", que: "Categorias" }));
  $("#evolucao").addEventListener("click", () => ir({ nome: "evolucao" }));
  $("#simulador").addEventListener("click", () => ir({ nome: "simulador" }));
  $("#encerrados").addEventListener("click", () => ir({ nome: "encerrados" }));
  $("#ajuda").addEventListener("click", () => ir({ nome: "ajuda" }));
  $("#backup").addEventListener("click", fazerBackup);
  $("#senha-backup").addEventListener("click", () => senhaDoBackup());
  $("#pedir").addEventListener("change", e => {
    if (e.target.checked) return criarCodigo(desenhar, desenhar);
    exigirCodigo("Digite o código para desligar", async () => {
      await gravar("senha", null);
      temCodigo = false;
      desenhar();
    }, desenhar);
  });
  $("#trocar")?.addEventListener("click", () => exigirCodigo("Digite o código atual", () => criarCodigo(desenhar, desenhar), desenhar));
  $("#procurar")?.addEventListener("click", async () => {
    const resposta = $("#resposta");
    try {
      await registro.update();
      resposta.textContent = registro.installing || registro.waiting ? "Baixando a atualização..." : "Você já está na versão mais nova.";
    } catch { resposta.textContent = "Sem internet agora."; }
  });
  $("#escuro").addEventListener("change", e => {
    document.documentElement.dataset.tema = e.target.checked ? "escuro" : "";
    localStorage.setItem("financeiro-tema", document.documentElement.dataset.tema);
  });
}

// ---------------------------------------------------------------- navegação
/** Abre uma tela por cima. Com trocar, substitui a atual. */
function ir(nova, trocar = false) {
  if (!trocar) pilha.push(sub);
  sub = nova;
  desenhar();
}
function voltar() {
  sub = pilha.pop() || null;
  desenhar();
}
let vistaDosJuros = "Contratos";
function trocarAba(nova, vista = "Contratos") {
  aba = nova;
  vistaDosJuros = vista;
  sub = null;
  pilha.length = 0;
  desenhar();
}

const contexto = {
  tela, dinheiro, seguro, diaMes, nomeDoMes, hoje, ir, voltar, redesenhar: () => desenhar(),
  get dados() { return dados; },
  get mes() { return mes; },
  get vistaDosJuros() { return vistaDosJuros; },
  verDosJuros: v => { vistaDosJuros = v; desenhar(); },
  recorteDoMes, ligarRecebimentos, buscarNoRecorte,
  async salvar(acao) {
    const [novos] = mudar(dados, acao, hoje());
    await gravar("dados", novos);
    dados = novos;
    if (!mudouDesde) await marcarMudanca(hoje());
  },
};
// depois de excluir aparece o Desfazer; ele só vale se nada mais mudou
contexto.excluir = async acao => {
  const antes = dados;
  await contexto.salvar(acao);
  const depois = dados;
  document.querySelector(".desfazer")?.remove();
  const barraDeDesfazer = Object.assign(document.createElement("div"), { className: "desfazer" });
  barraDeDesfazer.setAttribute("role", "status");
  barraDeDesfazer.innerHTML = "<span>Excluído</span><button>Desfazer</button>";
  barraDeDesfazer.querySelector("button").addEventListener("click", async () => {
    barraDeDesfazer.remove();
    if (dados !== depois) return alert("Não dá mais para desfazer: os dados já mudaram depois.");
    try { await gravar("dados", antes); dados = antes; desenhar(); }
    catch (e) { alert(e.message); }
  });
  document.body.append(barraDeDesfazer);
  setTimeout(() => barraDeDesfazer.remove(), 8000);
};
telas.ligar(contexto);
investir.ligar(contexto);
cadastro.ligar(contexto);
grafico.ligar(contexto);
futuro.ligar(contexto);
duvidas.ligar(contexto);
const TELAS = { ...telas, ...investir, ...cadastro, evolucao: grafico.evolucao, simulador: futuro.simulador, ajuda: duvidas.ajuda };

// ---------------------------------------------------------------- a barra de vidro
// fica fora da tela que é redesenhada: assim a bolha desliza de uma aba para a outra
const ABAS = ["inicio", "extrato", "juros", "mais"];
const bolha = nav.querySelector(".bolha");

function marcarAba() {
  const i = ABAS.indexOf(aba);
  if (nav.style.getPropertyValue("--aba") !== String(i)) {
    nav.style.setProperty("--aba", i);
    bolha.classList.remove("andando");
    void bolha.offsetWidth;   // recomeça o estica e encolhe
    bolha.classList.add("andando");
  }
  nav.querySelectorAll("button").forEach(b => b.toggleAttribute("aria-current", b.dataset.aba === aba));
}
nav.querySelectorAll("button").forEach(b => b.addEventListener("click", () => trocarAba(b.dataset.aba)));
// a barra só aparece depois do código e do primeiro banco
new MutationObserver(() => { nav.hidden = Boolean(tela.querySelector(":scope > .centro")); }).observe(tela, { childList: true });

// o + abre as opções em leque
const OPCOES = [
  ["Entrada", "Receita", "M17 7L7 17M7 9v8h8", "var(--entra)"],
  ["Saída", "Despesa", "M7 17L17 7M9 7h8v8", "var(--sai)"],
  ["Ajuste de saldo", "Ajuste", "M12 3v18M5 7h14M5 7l-3 6h6zM19 7l-3 6h6zM8 21h8", "#6b4a9e"],
  ["Transferência", "Transf.", "M4 9h15l-4-4M20 15H5l4 4", "#1f5f99"],
  ["Contrato", "Contrato", "M19 5L5 19M7.5 5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM16.5 14a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z", "#8a5a00"],
];

// o + pode ser arrastado; o lugar escolhido fica guardado neste aparelho
const LUGAR = "financeiro-mais";
function colocar(botao, x, y) {
  // sempre dentro da tela e acima da barra de baixo
  x = Math.min(Math.max(x, 8), innerWidth - botao.offsetWidth - 8);
  y = Math.min(Math.max(y, 8), innerHeight - botao.offsetHeight - 84);
  Object.assign(botao.style, { left: `${x}px`, top: `${y}px`, right: "auto", bottom: "auto" });
  return { x, y };
}

/** Encosta o + no canto da esquerda ou da direita da coluna do app. */
function encostar(botao, lado, y) {
  const folga = Math.max(0, (innerWidth - 520) / 2) + 16;
  colocar(botao, lado === "esquerda" ? folga : innerWidth - folga - botao.offsetWidth, y);
}

function arrastavel(botao) {
  const guardado = JSON.parse(localStorage.getItem(LUGAR) || "null");
  if (guardado) encostar(botao, guardado.lado, guardado.y);
  let inicio = null, lugar = null, arrastou = false;
  botao.addEventListener("pointerdown", e => {
    const caixa = botao.getBoundingClientRect();
    inicio = { x: e.clientX, y: e.clientY, dx: e.clientX - caixa.left, dy: e.clientY - caixa.top };
    lugar = null;
    arrastou = false;
    botao.classList.remove("encaixando");
    botao.setPointerCapture(e.pointerId);
  });
  botao.addEventListener("pointermove", e => {
    // um tremido do dedo ainda é toque, não arraste
    if (!inicio || (!arrastou && Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) < 8)) return;
    arrastou = true;
    lugar = colocar(botao, e.clientX - inicio.dx, e.clientY - inicio.dy);
  });
  const soltar = () => {
    if (inicio && lugar) {
      // puxou até o meio: ele segue sozinho para o outro canto
      const centro = lugar.x + botao.offsetWidth / 2, vinhaDaDireita = inicio.x - inicio.dx > innerWidth / 2;
      const lado = centro < innerWidth * (vinhaDaDireita ? 0.6 : 0.4) ? "esquerda" : "direita";
      botao.classList.add("encaixando");
      encostar(botao, lado, lugar.y);
      localStorage.setItem(LUGAR, JSON.stringify({ lado, y: lugar.y }));
    }
    inicio = null;
  };
  botao.addEventListener("pointerup", soltar);
  botao.addEventListener("pointercancel", soltar);
  // soltar depois de arrastar não abre o menu
  botao.addEventListener("click", e => { if (arrastou) { e.stopPropagation(); arrastou = false; } });
}

/** As opções abrem para o lado que tem espaço a partir de onde o + está. */
function abrirPerto(botao, opcoes) {
  if (!botao.style.left) return;
  const c = botao.getBoundingClientRect(), esquerda = c.left < innerWidth / 2, emBaixo = c.top < 300;
  Object.assign(opcoes.style, {
    left: esquerda ? `${c.left}px` : "auto", right: esquerda ? "auto" : `${innerWidth - c.right}px`,
    top: emBaixo ? `${c.bottom + 12}px` : "auto", bottom: emBaixo ? "auto" : `${innerHeight - c.top + 12}px`,
    alignItems: esquerda ? "flex-start" : "flex-end",
  });
  opcoes.classList.toggle("esquerda", esquerda);
}

function botaoDeLancar() {
  const menu = document.createElement("div");
  menu.className = "leque";
  menu.innerHTML = `<div class="opcoes-leque">${OPCOES.map(([nome, tipo, desenho, cor]) =>
    `<button data-tipo="${tipo}"><span>${nome}</span><i style="color:${cor}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${desenho}"/></svg></i></button>`).join("")}</div>
    <button class="mais-botao" id="novo" aria-label="Lançar" aria-expanded="false">+</button>`;
  const botao = menu.querySelector("#novo");
  const abrir = sim => {
    if (sim) abrirPerto(botao, menu.querySelector(".opcoes-leque"));
    menu.classList.toggle("aberto", sim);
    botao.setAttribute("aria-expanded", sim);
  };
  menu.addEventListener("click", e => {
    const escolhida = e.target.closest("[data-tipo]");
    if (escolhida?.dataset.tipo === "Ajuste") { abrir(false); return telas.ajustarPeloMais(desenhar); }
    if (escolhida) return ir(escolhida.dataset.tipo === "Contrato" ? { nome: "formContrato" } : { nome: "lancar", tipo: escolhida.dataset.tipo });
    abrir(e.target.closest("#novo") ? !menu.classList.contains("aberto") : false);
  });
  tela.append(menu);
  arrastavel(botao);
}

// só o meio da tela rola; ao redesenhar a mesma tela, a rolagem fica onde estava
let telaAnterior = null;
function desenhar() {
  const rolagem = tela.querySelector("main")?.scrollTop || 0;
  marcarAba();
  pintar();
  const atual = sub || aba, meio = tela.querySelector("main");
  if (meio && atual === telaAnterior) meio.scrollTop = rolagem;
  telaAnterior = atual;
}

function pintar() {
  if (sub) return TELAS[sub.nome](sub);
  // o + aparece nas quatro telas da barra
  if (aba === "extrato") telas.extrato(extratoEstado);
  else if (aba === "juros") investir.investimentos();
  else if (aba === "mais") { mostrar(mais()); ligarMais(); }
  else { mostrar(inicio()); ligarInicio(); }
  botaoDeLancar();
}

// ---------------------------------------------------------------- uso sem internet e atualização
let registro = null;

const temVersaoNova = () => Boolean(registro?.waiting && navigator.serviceWorker.controller);
function atualizarApp() {
  navigator.serviceWorker.addEventListener("controllerchange", () => location.reload());
  registro.waiting.postMessage("atualizar");
}

async function instalar() {
  if (!("serviceWorker" in navigator) || location.protocol !== "https:") return;
  navigator.storage?.persist?.();
  registro = await navigator.serviceWorker.register("sw.js");
  // procura versão nova ao abrir e ao voltar para o app
  const procurar = () => registro.update().catch(() => {});
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") procurar(); });
  procurar();
}

// ---- puxar a tela para baixo procura versão nova (o iPhone não faz isso num app instalado)
const PUXAR = 90;
/** Só procura: se houver versão nova, o aviso aparece no Início e quem usa toca nele. */
async function procurarVersao() {
  if (registro) {
    try {
      await registro.update();
      const baixando = registro.installing;
      if (baixando) await new Promise(pronto => baixando.addEventListener("statechange", () => { if (baixando.state !== "installing") pronto(); }));
    } catch { /* sem internet: não mostra nada */ }
  }
  desenhar();
}

function ligarPuxar() {
  const bolha = Object.assign(document.createElement("div"), { id: "puxar", hidden: true });
  bolha.setAttribute("role", "status");
  bolha.setAttribute("aria-label", "Atualizando");
  bolha.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5"/></svg>';
  document.body.append(bolha);
  const icone = bolha.firstChild;
  let inicio = null, puxado = 0, ocupado = false;
  tela.addEventListener("touchstart", e => {
    const main = tela.querySelector(":scope > main");
    // só nas telas da barra, no alto da lista, sem folha aberta: num cadastro o gesto apagaria o que foi digitado
    const pode = !ocupado && !sub && main && main.scrollTop <= 0 && e.touches.length === 1
      && !document.querySelector(".fundo") && !e.target.closest(".leque");
    inicio = pode ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
    puxado = 0;
  }, { passive: true });
  tela.addEventListener("touchmove", e => {
    if (!inicio) return;
    const dy = e.touches[0].clientY - inicio.y;
    puxado = Math.abs(e.touches[0].clientX - inicio.x) > dy ? 0 : dy;
    bolha.hidden = puxado <= 20;
    icone.style.transform = `rotate(${puxado * 3}deg)`;
    bolha.style.opacity = Math.min(1, puxado / PUXAR);
  }, { passive: true });
  const soltar = async e => {
    if (!inicio) return;
    inicio = null;
    if (e.type === "touchcancel" || puxado <= PUXAR) { bolha.hidden = true; return; }
    ocupado = true;
    icone.style.transform = "";
    bolha.classList.add("girando");
    // um instante a mais para o ícone ser visto quando a resposta é imediata
    await Promise.all([procurarVersao(), new Promise(r => setTimeout(r, 700))]);
    bolha.classList.remove("girando");
    bolha.hidden = true;
    ocupado = false;
  };
  tela.addEventListener("touchend", soltar);
  tela.addEventListener("touchcancel", soltar);
}

document.documentElement.dataset.tema = localStorage.getItem("financeiro-tema") || "";
ligarPuxar();
instalar().catch(() => {});
entrar();
