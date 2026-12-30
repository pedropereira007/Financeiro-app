// Investimentos: contratos, parcelas, aplicações e dívidas.
import * as r from "./regras.js";
import { semAcento } from "./regras.js";
import * as o from "./operacoes.js";
import * as c from "./contratos.js";
import { montarPdf } from "./contrato_pdf.js";
import { folha, calendario, dataNaFolha, listaDeCategorias, campoData, escolha, texto, campoValor, numero, dataBR, topo, CALCULADORA, LUPA, ligarSoma } from "./telas.js";

let app;
export const ligar = contexto => { app = contexto; };

const $ = s => app.tela.querySelector(s);
const todos = s => [...app.tela.querySelectorAll(s)];
const contas = () => r.contas(app.dados);
const selo = (feito, nome) => `<em class="selo ${feito ? "feito" : "falta"}">${feito ? "✓ " : ""}${nome}</em>`;
const linha = (atributos, nome, abaixo, direita) =>
  `<button class="registro" ${atributos}><span>${app.seguro(nome)}<small>${abaixo}</small></span><span class="direita">${direita}</span></button>`;
const guardar = f => todos(".formulario input, .formulario select").forEach(x => { f[x.id] = x.type === "checkbox" ? x.checked : x.value; });
const pintar = (titulo, corpo, direita) => {
  app.tela.innerHTML = `${topo(titulo, direita)}<main>${corpo}</main>`;
  $("#voltar").addEventListener("click", app.voltar);
};
const ligarData = (f, campo = "data") => $(`#${campo}`)?.addEventListener("click", () => {
  guardar(f);
  calendario(f[campo], d => { f[campo] = d; app.redesenhar(); });
});
async function tentar(acao, depois = app.voltar, como = app.salvar) {
  try { await como(acao); depois(); }
  catch (e) {
    const aviso = app.tela.querySelector(".painel .aviso") || $(".aviso");
    if (!aviso) return alert(e.message);
    aviso.textContent = e.message;
    aviso.scrollIntoView({ block: "center" });
  }
}
const perguntar = (pergunta, acao, depois = app.redesenhar) => { if (confirm(pergunta)) tentar(acao, depois); };

// igual ao perguntar, mas com o Desfazer depois
const apagar = (pergunta, acao, depois = app.redesenhar) => { if (confirm(pergunta)) tentar(acao, depois, app.excluir); };

const taxaBR = v => String(v).replace(".", ",");
const recebidas = lista => lista.filter(p => p.situacao === "Recebida" || p.situacao === "Recebida antes").length;

const condicao = k => c.combinado(k["Tipo"]) ? `${app.dinheiro(k["Valor do mês"])} por mês`
  : k["Tipo"] === "Só capital" ? "" : `${taxaBR(k["Taxa (% ao mês)"])}% ao mês`;

function resumoDoContrato(t, k) {
  if (k["Situação"] === "Renegociado") return "Renegociado";
  if (c.semPrazo(k["Tipo"])) return `${k["Tipo"]} · ${condicao(k)}`;
  return `Dia ${Number(k["1ª parcela"].slice(8))} · ${recebidas(c.parcelas(t, k["ID"]))} de ${k["Parcelas"]}`;
}

function todosOsContratos() {
  const t = app.dados;
  const soma = lista => r.centavos(lista.reduce((s, l) => s + (l["Orçado"] || 0), 0));
  return t["Contratos"].map(k => {
    const abertas = t["Lançamentos"].filter(l => l["Contrato"] === k["ID"] && l["Parcela"] && !l["Confirmado"]);
    const primeira = Math.min(...abertas.map(l => l["Parcela"])), dela = abertas.filter(l => l["Parcela"] === primeira);
    const saldo = k["Situação"] === "Renegociado" ? 0 : c.saldoDevedor(t, k["ID"]);
    const jurosAbertos = k["Situação"] === "Renegociado" ? 0 : soma(t["Lançamentos"].filter(l => l["Contrato"] === k["ID"] && l["Parte"] === "Juros" && !l["Confirmado"]));
    return { k, saldo, aberto: { juros: jurosAbertos, capital: saldo }, recebido: recebidoDo(t, k["ID"]),
      proxima: dela.length ? { data: dela[0]["Data"], juros: soma(dela.filter(l => l["Parte"] === "Juros")),
        capital: soma(dela.filter(l => l["Parte"] === "Capital")) } : null };
  });
}

/** O que já entrou num contrato, separado em juros e capital. */
function recebidoDo(t, id) {
  let juros = 0, capital = 0;
  const somar = (parte, v) => { if (parte === "Juros") juros += v || 0; else capital += v || 0; };
  for (const l of c.linhasDoContrato(t, id)) if (l["Confirmado"] && l["Tipo"] === "Entrada") somar(l["Parte"], l["Realizado"]);
  for (const p of c.parcelas(t, id)) if (p.situacao === "Recebida antes") { juros += p.juros; capital += p.capital; }
  // o histórico antigo não tem lançamento, mas também entrou
  for (const e of t["Etapas contratos"]) if (e["Contrato"] === id && !e["Lançamento"]) {
    if (e["Tipo"] === "Pagou juros") juros += e["Valor"] || 0;
    if (e["Tipo"] === "Devolveu capital") capital += e["Valor"] || 0;
  }
  return { juros: r.centavos(juros), capital: r.centavos(capital) };
}

const reais = v => v.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
/** Juros, capital e total; com a calculadora ligada, cada valor pode ser marcado. */
const tresColunas = (linhas, marcavel) => `<span class="valores-ct"><i></i><i>Juros</i><i>Capital</i><i>Total</i>${linhas.map(([nome, v]) =>
  `<i>${nome}</i>${[v.juros, v.capital, r.centavos(v.juros + v.capital)].map(x => `<b${marcavel ? ` data-soma="${x}"` : ""}>${reais(x)}</b>`).join("")}`).join("")}</span>`;

const cartaoDoContrato = x => `<button class="registro ct" data-contrato="${x.k["ID"]}" data-nome="${app.seguro(c.nomeDoContrato(app.dados, x.k["ID"]))}">
  <span>${app.seguro(c.nomeDoContrato(app.dados, x.k["ID"]))}<small>${resumoDoContrato(app.dados, x.k)}${x.proxima ? ` · próxima ${app.diaMes(x.proxima.data)}` : ""}</small></span>
  ${tresColunas([["Em aberto", x.aberto], ["Recebido", x.recebido]], true)}</button>`;

/** O nome digitado, sem ligar para acento nem maiúscula. */
let busca = "", buscando = false; // o campo só aparece depois de tocar na lupa
const serve = nome => semAcento(nome).includes(semAcento(busca.trim()));

export function encerrados() {
  const lista = todosOsContratos().filter(x => !(x.saldo > 0));
  pintar("Encerrados", `<section class="quadro">${lista.map(cartaoDoContrato).join("") || '<p class="leve">Nenhum contrato encerrado.</p>'}</section>`);
  ligarContratos();
}

// com a calculadora ligada o toque marca o valor; não abre o contrato
const ligarContratos = () => todos("[data-contrato]").forEach(b => b.addEventListener("click", () => {
  if (!$("main").classList.contains("somando")) app.ir({ nome: "contrato", id: Number(b.dataset.contrato) });
}));

// ---------------------------------------------------------------- tela Juros e capital
export function investimentos() {
  const t = app.dados, mes = app.mes;
  const soma = (lista, f) => r.centavos(lista.reduce((s, x) => s + (f(x) || 0), 0));
  const contratos = todosOsContratos();
  // os juros que ainda vão entrar: todas as linhas de juros não recebidas
  const juros = soma(t["Lançamentos"].filter(l => l["Contrato"] && l["Parte"] === "Juros" && !l["Confirmado"]), l => l["Orçado"]);
  const bancos = r.saldoTotal(t);
  const capital = soma(contratos, x => x.saldo);
  const vista = app.vistaDosJuros;
  const barra = `<div class="segmentos" role="group" aria-label="O que mostrar">${["Contratos", "Falta receber", "Recebidos"]
    .map(v => `<button type="button" data-vista="${v}" aria-pressed="${v === vista}">${v}</button>`).join("")}</div>`;
  const campoDeBusca = `<input type="search" id="nome-buscado" class="busca-nome" placeholder="Buscar por nome" aria-label="Buscar por nome" autocomplete="off" value="${app.seguro(busca)}" ${buscando ? "" : "hidden"}>`;
  const ligarBarra = filtrar => {
    todos("[data-vista]").forEach(b => b.addEventListener("click", () => app.verDosJuros(b.dataset.vista)));
    $("#nome-buscado").addEventListener("input", e => { busca = e.target.value; filtrar(); });
    $("#buscar").setAttribute("aria-pressed", buscando);
    $("#buscar").addEventListener("click", () => {
      buscando = !buscando;
      busca = "";
      app.redesenhar();
      if (buscando) $("#nome-buscado").focus();
    });
    filtrar();
  };
  if (vista !== "Contratos") {
    app.tela.innerHTML = `<header class="topo">${LUPA}Juros e capital${CALCULADORA}</header><main>${barra}${campoDeBusca}${app.recorteDoMes(vista)}</main>`;
    app.ligarRecebimentos(vista);
    ligarBarra(() => app.buscarNoRecorte(vista, serve));
    return ligarSoma(`juros:${vista}`);
  }
  app.tela.innerHTML = `<header class="topo">${LUPA}Juros e capital${CALCULADORA}</header><main>${barra}${campoDeBusca}
    <section class="quadro" id="do-nome" hidden></section>
    <section class="quadro geral">
      <div class="partes">${[["Capital", capital], ["Juros a entrar", juros], ["Saldo bancos", bancos]]
        .map(([nome, v]) => `<div data-soma="${v}"><small>${nome}</small><b class="${v < 0 ? "sai" : ""}">${app.dinheiro(v)}</b></div>`).join("")}</div>
      <div class="soma"><span>Total geral</span><b>${app.dinheiro(r.centavos(capital + juros + bancos))}</b></div></section>
    <section class="quadro"><b>Contratos</b>${contratos.map(cartaoDoContrato).join("")}<p class="leve" id="sem-contrato" hidden></p></section></main>`;
  ligarContratos();
  // sem busca, só os contratos em aberto; buscando um nome, aparece tudo dele
  ligarBarra(() => {
    const procurando = Boolean(busca.trim());
    const vale = contratos.map(x => procurando ? serve(c.nomeDoContrato(t, x.k["ID"])) : x.saldo > 0);
    todos("[data-contrato]").forEach((b, i) => { b.hidden = !vale[i]; });
    const achados = contratos.filter((x, i) => vale[i]);
    $("#sem-contrato").hidden = achados.length > 0;
    $("#sem-contrato").textContent = procurando ? "Nenhum contrato com esse nome." : "Nenhum contrato em aberto. Toque no + para criar.";
    const total = campo => ({ juros: soma(achados, x => x[campo].juros), capital: soma(achados, x => x[campo].capital) });
    $(".geral").hidden = procurando;
    $("#do-nome").hidden = !procurando || !achados.length;
    $("#do-nome").innerHTML = `<b>${achados.length} ${achados.length === 1 ? "contrato" : "contratos"}</b>${tresColunas([["Em aberto", total("aberto")], ["Recebido", total("recebido")]], false)}`;
  });
  ligarSoma("juros:Contratos");
}

// ---------------------------------------------------------------- um contrato
const acao = (atributos, nome, desenho, cor = "") => `<button type="button" class="acao ${cor}" ${atributos}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${desenho}"/></svg><span>${nome}</span></button>`;
/** Abre as opções de compartilhar do celular; onde não houver, baixa o arquivo. */
async function compartilhar(arquivo) {
  try {
    if (navigator.canShare?.({ files: [arquivo] })) return await navigator.share({ files: [arquivo] });
    const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(arquivo), download: arquivo.name });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  } catch (erro) {
    // fechar sem escolher não é erro
    if (erro.name !== "AbortError") alert("Não consegui compartilhar. Tente de novo.");
  }
}

export function contrato(estado) {
  const t = app.dados, k = t["Contratos"].find(x => x["ID"] === estado.id);
  if (!k) return app.voltar();
  const id = k["ID"], lista = c.parcelas(t, id), saldo = c.saldoDevedor(t, id), ativo = k["Situação"] !== "Renegociado";
  // todas numa lista só, em ordem, como no computador
  const parcela = p => {
    const aberta = p.situacao === "A receber" || p.situacao === "Parcial";
    return linha(`data-parcela="${p.numero}"`, `Parcela ${p.numero}`,
      `${dataBR(p.data)}<br>juros ${app.dinheiro(p.juros)} · capital ${app.dinheiro(p.capital)}`,
      app.dinheiro(aberta ? p.aberto : p.recebido) + selo(!aberta, p.situacao));
  };
  const avulsas = c.linhasDoContrato(t, id).filter(x => !x["Parcela"]);
  const passos = c.semPrazo(k["Tipo"]) ? c.passos(t, id).reverse() : [];
  pintar(c.codigo(id), `
    <section class="quadro"><b>${app.seguro(k["Nome"])}</b>
      <p class="leve">${k["Tipo"]}${condicao(k) ? ` · ${condicao(k)}` : ""} · ${app.dinheiro(k["Capital"])}${ativo ? "" : " · Renegociado"}</p>
      <div class="linha"><span>Saldo devedor</span><b class="grande">${app.dinheiro(saldo)}</b></div>
      ${k["Parcelas"] ? `<progress class="entra" max="${k["Parcelas"]}" value="${recebidas(lista)}"></progress><p class="leve">${recebidas(lista)} de ${k["Parcelas"]} parcelas recebidas</p>` : ""}
      ${k["Anotações"] ? `<p class="leve">${app.seguro(k["Anotações"])}</p>` : ""}</section>
    <section class="quadro"><b>Parcelas</b>${lista.map(parcela).join("") || '<p class="leve">Nenhuma parcela ainda.</p>'}</section>
    ${c.semPrazo(k["Tipo"]) && passos.length ? `<section class="quadro"><b>Passos</b><p class="leve">Toque para excluir.</p>${passos.map(e => linha(`data-etapa="${e["ID"]}"`, e["Tipo"],
      `${dataBR(e["Data"])}${e["Descrição"] ? " · " + app.seguro(e["Descrição"]) : ""}`, `${app.dinheiro(e["Valor"])}<small>restou ${app.dinheiro(e.restou)}</small>`)).join("")}</section>` : ""}
    ${!c.semPrazo(k["Tipo"]) && avulsas.length ? `<section class="quadro"><b>Capital devolvido</b><p class="leve">Toque para desfazer.</p>${avulsas.map(x => linha(`data-capital="${x["ID"]}"`, "Devolução de capital",
      dataBR(x["Data pagamento"] || x["Data"]), app.dinheiro(x["Realizado"]))).join("")}</section>` : ""}
    <section class="quadro acoes">
      ${saldo > 0 && ativo ? acao('data-modo="receber"', "Receber capital", "M12 4v10M8 10l4 4 4-4M5 19h14") : ""}
      ${c.semPrazo(k["Tipo"]) && ativo ? acao('data-modo="emprestar"', "Emprestar mais", "M12 5v14M5 12h14") + acao('data-modo="antiga"', "Etapa antiga", "M12 8v4l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z") : ""}
      ${ativo ? acao('id="alterar"', "Alterar", "M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3") + acao('id="renegociar"', "Renegociar", "M4 9h14l-4-4M20 15H6l4 4") : ""}
      ${acao('id="compartilhar"', "Compartilhar", "M12 15V4M8 7l4-4 4 4M7 11H5v9h14v-9h-2")}
      ${acao('id="excluir"', "Excluir", "M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13", "sai")}</section>`);
  todos("[data-parcela]").forEach(b => b.addEventListener("click", () => app.ir({ nome: "parcela", id, numero: Number(b.dataset.parcela) })));
  todos("[data-modo]").forEach(b => b.addEventListener("click", () => app.ir({ nome: "capital", id, modo: b.dataset.modo })));
  $("#compartilhar").addEventListener("click", () => compartilhar(montarPdf(app.dados, id, app.hoje())));
  $("#alterar")?.addEventListener("click", () => app.ir({ nome: "formContrato", id }));
  $("#renegociar")?.addEventListener("click", () => app.ir({ nome: "formContrato", id, renegociar: true }));
  $("#excluir").addEventListener("click", () => apagar("Excluir este contrato e as parcelas dele?", x => c.excluirContrato(x, id), app.voltar));
  todos("[data-etapa]").forEach(b => b.addEventListener("click", () => apagar("Excluir este passo? Se ele mexeu em conta, o saldo volta.", x => c.excluirEtapa(x, Number(b.dataset.etapa)))));
  todos("[data-capital]").forEach(b => b.addEventListener("click", () => perguntar("Desfazer esta devolução de capital?", x => c.desfazerCapital(x, Number(b.dataset.capital)))));
}

// ---------------------------------------------------------------- uma parcela
export function parcela(estado) {
  const t = app.dados, id = estado.id;
  const p = t["Contratos"].some(x => x["ID"] === id) && c.parcelas(t, id).find(x => x.numero === estado.numero);
  if (!p) return app.voltar();
  const k = c.contratoDe(t, id), aReceber = p.situacao === "A receber" || p.situacao === "Parcial";
  const feitas = c.linhasDoContrato(t, id).filter(x => x["Parcela"] === p.numero && x["Confirmado"]);
  const f = estado.f ??= { valor: numero(p.aberto), data: app.hoje(), conta: "" };
  const quebra = (nome, v, forte = "") => `<div class="linha ${forte}"><span>${nome}</span><span>${app.dinheiro(v)}</span></div>`;
  let corpo = `<b>${c.codigo(id)} · parcela ${p.numero}${k["Parcelas"] ? " de " + k["Parcelas"] : ""}</b><p class="leve">Vence ${dataBR(p.data)}</p>
    ${quebra("Juros", p.juros)}${quebra("Capital", p.capital)}${quebra("Parcela", p.valor, "forte")}`;
  const abertas = c.linhasDoContrato(t, id).filter(x => x["Parcela"] === p.numero && !x["Confirmado"]);
  const falta = parte => r.centavos(abertas.filter(x => x["Parte"] === parte).reduce((s, x) => s + (x["Orçado"] || 0), 0));
  const faltaJuros = falta("Juros"), faltaCapital = falta("Capital");
  if (feitas.length) corpo += feitas.map(x => `<p class="leve">✓ ${x["Parte"]} ${app.dinheiro(x["Realizado"])} em ${dataBR(x["Data pagamento"])} · ${app.seguro(x["Conta"])}</p>`).join("");
  const desconto = r.centavos(feitas.reduce((s, x) => s + (x["Desconto"] || 0), 0));
  if (desconto) corpo += `<p class="leve">Quitada com desconto de ${app.dinheiro(desconto)}.</p>`;
  if (aReceber && feitas.length) corpo += quebra("Falta juros", faltaJuros) + quebra("Falta capital", faltaCapital);
  if (p.situacao === "Recebida antes") corpo += '<p class="leve">Recebida antes de entrar no programa.</p>';
  if (aReceber) corpo += `<div class="chips"><button type="button" data-baixa="${p.aberto}">Tudo ${app.dinheiro(p.aberto)}</button>
      ${faltaJuros && faltaCapital ? `<button type="button" data-baixa="${faltaJuros}">Só juros ${app.dinheiro(faltaJuros)}</button>` : ""}
      <button type="button" data-baixa="">Uma parte</button></div>` + campoValor(f.valor, "Valor recebido") + campoData("data", "Data", f.data) + escolha("conta", "Banco que recebeu", contas(), f.conta, "Escolher")
    + `<div class="campo"><label for="quitar">Quitar a parcela<small>Recebi menos e considero tudo pago. A diferença não será cobrada.</small></label><input id="quitar" type="checkbox" role="switch" ${f.quitar ? "checked" : ""}></div>`
    + '<p class="leve">Entra primeiro nos juros, depois no capital. O que faltar continua a receber, a não ser que a parcela seja quitada.</p><p class="aviso" role="alert"></p><button class="principal" id="receber">Confirmar recebimento</button>';
  if (p.situacao === "Recebida antes" && k["Situação"] !== "Renegociado") corpo += '<p class="aviso" role="alert"></p><button class="ligacao sai" id="nao-paga">Informar como não paga</button>';
  if (feitas.length) corpo += `<p class="aviso" role="alert"></p><button class="ligacao sai" id="desfazer">Desfazer o recebimento</button>`;
  pintar(aReceber ? "Confirmar recebimento" : "Parcela", `<section class="quadro formulario">${corpo}</section>
    <section class="quadro">${aReceber && k["Situação"] !== "Renegociado" ? '<button class="item" id="renegociar">Renegociar o contrato</button>' : ""}
      <button class="item" id="abrir-contrato">Abrir o contrato</button></section>`);
  todos("[data-baixa]").forEach(b => b.addEventListener("click", () => {
    guardar(f);
    f.valor = numero(Number(b.dataset.baixa));
    $("#valor").value = f.valor;
    if (!f.valor) $("#valor").focus();
  }));
  $("#renegociar")?.addEventListener("click", () => app.ir({ nome: "formContrato", id, renegociar: true }));
  $("#abrir-contrato").addEventListener("click", () => app.ir({ nome: "contrato", id }));
  ligarData(f);
  $("#receber")?.addEventListener("click", () => { guardar(f); tentar(x => c.receberParcela(x, id, p.numero, f, app.hoje())); });
  $("#nao-paga")?.addEventListener("click", () => perguntar("Marcar esta parcela como não paga? Ela volta a ser cobrada.", x => c.marcarNaoPaga(x, id, p.numero)));
  $("#desfazer")?.addEventListener("click", () => perguntar("Desfazer o recebimento desta parcela? Juros e capital voltam juntos.", x => c.desfazerParcela(x, id, p.numero), app.voltar));
}

// ---------------------------------------------------------------- receber capital, emprestar mais, etapa antiga
export function capital(estado) {
  const t = app.dados, id = estado.id, modo = estado.modo;
  const titulo = { receber: "Receber capital", emprestar: "Emprestar mais", antiga: "Etapa antiga" }[modo];
  const f = estado.f ??= { valor: "", data: app.hoje(), conta: "", descricao: "", tipo: "Emprestou mais" };
  pintar(titulo, `<section class="quadro formulario"><b>${app.seguro(c.nomeDoContrato(t, id))}</b><p class="leve">Falta voltar ${app.dinheiro(c.saldoDevedor(t, id))}</p>
    ${modo === "antiga" ? '<p class="leve">Só registra o histórico: não mexe em nenhuma conta.</p>' + escolha("tipo", "O que aconteceu", ["Emprestou mais", "Devolveu capital", "Pagou juros"], f.tipo) : ""}
    ${campoValor(f.valor)}${campoData("data", "Data", f.data)}
    ${modo === "antiga" ? "" : escolha("conta", modo === "receber" ? "Banco que recebeu" : "Banco de onde saiu", contas(), f.conta, "Escolher")}
    ${modo === "receber" ? "" : texto("descricao", "Descrição", f.descricao)}
    <p class="aviso" role="alert"></p><button class="principal" id="salvar">Salvar</button></section>`);
  ligarData(f);
  $("#salvar").addEventListener("click", () => {
    guardar(f);
    const fazer = { receber: c.receberCapital, emprestar: c.emprestarMais, antiga: c.etapaAntiga }[modo];
    tentar(x => fazer(x, id, f));
  });
}

// ---------------------------------------------------------------- novo, alterar e renegociar
export function formContrato(estado) {
  const t = app.dados, { id, renegociar } = estado;
  if (!estado.f) {
    const base = id ? c.contratoDe(t, id) : t["Contratos"].at(-1);
    const dados = base ? c.dadosDoContrato(base) : {};
    const f = id ? dados : { categoria_juros: dados.categoria_juros, categoria_capital: dados.categoria_capital };
    if (renegociar) Object.assign(f, { capital: c.saldoDevedor(t, id), primeira: "", recebidas_antes: "", emprestado_em: app.hoje() });
    estado.f = { ...f, conta: "", nome: f.nome || "", tipo: f.tipo || c.TIPOS[0], capital: numero(f.capital), taxa: taxaBR(f.taxa || ""),
      parcelas: f.parcelas || "", valor_mes: numero(f.valor_mes), primeira: f.primeira || "", recebidas_antes: f.recebidas_antes || "", anotacoes: f.anotacoes || "" };
  }
  const f = estado.f;
  const categoria = (campo, rotulo) => `<div class="campo"><label>${rotulo}</label><button type="button" data-categoria="${campo}">${app.seguro(f[campo] || "Escolher")}</button></div>`;
  pintar(renegociar ? "Renegociar" : id ? "Alterar contrato" : "Novo contrato", `<section class="quadro formulario">
    ${renegociar ? `<p class="leve">Capital que falta voltar: ${app.dinheiro(c.saldoDevedor(t, id))}. Juros em aberto: ${app.dinheiro(r.centavos(t["Lançamentos"]
      .filter(x => x["Contrato"] === id && x["Parte"] === "Juros" && !x["Confirmado"] && x["Data"] <= app.hoje()).reduce((s, x) => s + x["Orçado"], 0)))} (vencidos).
      As parcelas em aberto deste contrato saem. Se os juros vencidos ainda vão ser cobrados, some ao capital novo.</p>` : ""}
    ${texto("nome", "Nome", f.nome)}${escolha("tipo", "Tipo", c.TIPOS, f.tipo)}
    ${texto("capital", "Capital", f.capital, 'inputmode="decimal"')}
    ${c.combinado(f.tipo) ? texto("valor_mes", "Valor do mês", f.valor_mes, 'inputmode="decimal"') : f.tipo === "Só capital" ? "" : texto("taxa", "Taxa (% ao mês)", f.taxa, 'inputmode="decimal"')}
    ${c.semPrazo(f.tipo) || c.combinado(f.tipo) ? "" : texto("parcelas", "Parcelas", f.parcelas, 'inputmode="numeric"')}
    ${campoData("primeira", c.semPrazo(f.tipo) ? "1º vencimento dos juros" : "1ª parcela", f.primeira)}
    ${c.soCapital(f.tipo) ? "" : categoria("categoria_juros", "Categoria dos juros")}${categoria("categoria_capital", "Categoria do capital")}
    ${!renegociar ? `<div class="campo"><label for="em_dia">Está em dia<small>O que venceu antes de hoje já foi pago e não entra no banco.</small></label><input id="em_dia" type="checkbox" role="switch" ${f.em_dia ? "checked" : ""}></div>` : ""}
    ${c.semPrazo(f.tipo) && !f.recebidas_antes ? "" : texto("recebidas_antes", "Recebidas antes", f.recebidas_antes, 'placeholder="ex.: 1-13, 15"')}${f.tipo === "Combinado juros" ? "" : campoData("emprestado_em", "Emprestado em", f.emprestado_em)}${texto("anotacoes", "Anotações", f.anotacoes)}
    <p class="aviso" role="alert"></p><button class="principal" id="salvar">Salvar</button></section>`);
  ligarData(f, "primeira");
  ligarData(f, "emprestado_em");
  $("#tipo").addEventListener("change", () => { guardar(f); app.redesenhar(); });
  todos("[data-categoria]").forEach(b => b.addEventListener("click", () => {
    guardar(f);
    listaDeCategorias("Entrada", nome => { f[b.dataset.categoria] = nome; app.redesenhar(); });
  }));
  $("#salvar").addEventListener("click", () => {
    guardar(f);
    f.hoje = app.hoje();
    f.em_dia_ate = f.em_dia && f.primeira < app.hoje() ? app.hoje() : "";
    tentar(x => {
      if (renegociar) c.renegociar(x, id, f, app.hoje());
      else if (id) c.alterarContrato(x, id, f);
      else c.criarContrato(x, f);
    }, renegociar ? () => { app.voltar(); app.voltar(); } : app.voltar);
  });
}

