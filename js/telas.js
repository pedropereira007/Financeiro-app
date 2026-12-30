// Lançar, Extrato e o detalhe de um lançamento.
import * as r from "./regras.js";
import * as o from "./operacoes.js";
import * as ct from "./contratos.js";

/** app = { dados, mes, hoje(), ir(sub), voltar(), salvar(acao), tela, dinheiro, seguro, diaMes, nomeDoMes } */
let app;
export const ligar = contexto => { app = contexto; };

const $ = s => app.tela.querySelector(s);
const todos = s => [...app.tela.querySelectorAll(s)];
export const dataBR = d => d ? `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "Escolher";
export const topo = (titulo, direita = "<span></span>") => `<header class="topo"><button id="voltar"><b>‹ Voltar</b></button>${titulo}${direita}</header>`;
const LAPIS = '<button id="lapis" aria-label="Editar a compra toda"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3"/></svg></button>';
// "Desp. Lazer" vira "Lazer" na linha de baixo
const curta = c => app.seguro(String(c || "").replace(/^(Desp|Rec)\.\s*/, ""));
const linhaValor = v => `<span class="${v < 0 ? "sai" : "entra"}">${app.dinheiro(v)}</span>`;

// ---------------------------------------------------------------- peças: calendário e listas
export function folha(html) {
  const fundo = document.createElement("div");
  fundo.className = "fundo";
  fundo.innerHTML = `<div class="painel"><button class="fechar" aria-label="Fechar">×</button>${html}</div>`;
  fundo.addEventListener("click", e => { if (e.target === fundo || e.target.closest(".fechar")) fundo.remove(); });
  app.tela.append(fundo);
  return fundo;
}

export const botaoMes = nome => `<button type="button" id="escolher-mes" class="escolher">${nome}</button>`;
export const botaoAno = ano => `<button type="button" id="escolher-ano" class="escolher">${ano}</button>`;
export const topoDoMes = nome => `<header class="topo"><span></span>${botaoMes(nome)}<span></span></header>`;

// roleta de mês e ano ("AAAA-MM"), ou só de ano (número)
export function roleta(marcado, escolher) {
  const soAno = typeof marcado === "number";
  const ano = soAno ? marcado : Number(marcado.slice(0, 4)), hoje = Number(app.hoje().slice(0, 4));
  const de = Math.min(ano, hoje) - 10, anos = Array.from({ length: Math.max(ano, hoje) + 11 - de }, (_, i) => de + i);
  const nomes = Array.from({ length: 12 }, (_, i) => app.nomeDoMes(`2000-${String(i + 1).padStart(2, "0")}`).split(" ")[0]);
  const coluna = (id, rotulo, itens) => `<div id="${id}" role="group" aria-label="${rotulo}">${itens.map(x => `<button type="button">${x}</button>`).join("")}</div>`;
  const fundo = folha(`<b>${soAno ? "Escolher o ano" : "Escolher o mês"}</b><div class="roleta">
    ${soAno ? "" : coluna("roda-mes", "Mês", Array(21).fill(nomes).flat())}${coluna("roda-ano", "Ano", anos)}</div>
    <button class="principal" id="pronto">Pronto</button>`);
  const rodaMes = fundo.querySelector("#roda-mes"), rodaAno = fundo.querySelector("#roda-ano");
  const posicao = roda => Math.max(0, Math.min(roda.children.length - 1, Math.round(roda.scrollTop / 40)));
  for (const roda of [rodaMes, rodaAno].filter(Boolean)) {
    const marcar = () => [...roda.children].forEach((x, i) => x.classList.toggle("meio", i === posicao(roda)));
    roda.scrollTop = (roda === rodaAno ? ano - de : 120 + Number(marcado.slice(5)) - 1) * 40;
    roda.addEventListener("scroll", marcar);
    roda.addEventListener("click", e => {
      const i = [...roda.children].indexOf(e.target);
      if (i >= 0) roda.scrollTo({ top: i * 40, behavior: "smooth" });
    });
    marcar();
  }
  // passando de Dezembro para Janeiro (ou voltando), o ano acompanha
  if (rodaMes) {
    let volta = Math.floor(posicao(rodaMes) / 12);
    rodaMes.addEventListener("scroll", () => {
      const agora = Math.floor(posicao(rodaMes) / 12);
      if (agora === volta) return;
      rodaAno.scrollTop = (posicao(rodaAno) + agora - volta) * 40;
      volta = agora;
    });
  }
  fundo.querySelector("#pronto").addEventListener("click", () => {
    // ler antes de fechar: fora da tela a rolagem volta a zero
    const a = anos[posicao(rodaAno)], m = soAno ? 0 : posicao(rodaMes) % 12 + 1;
    fundo.remove();
    escolher(soAno ? a : `${a}-${String(m).padStart(2, "0")}`);
  });
}

export function calendario(marcada, escolher) {
  let mes = r.mesDe(marcada || app.hoje());
  const fundo = folha('<div class="cal"></div>'), caixa = fundo.querySelector(".cal");
  const desenhar = () => {
    const [a, m] = mes.split("-").map(Number);
    const vazios = new Date(a, m - 1, 1).getDay(), dias = new Date(a, m, 0).getDate();
    const celulas = "<span></span>".repeat(vazios) + Array.from({ length: dias }, (_, i) => {
      const d = r.diaNoMes(mes, i + 1);
      return `<button data-dia="${d}" class="${d === marcada ? "marcado" : d === app.hoje() ? "hoje" : ""}">${i + 1}</button>`;
    }).join("");
    caixa.innerHTML = `<div class="calmes">${botaoMes(app.nomeDoMes(mes))}</div><div class="dias">${[..."DSTQQSS"].map(x => `<i>${x}</i>`).join("")}${celulas}</div>`;
  };
  caixa.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (b?.id === "escolher-mes") roleta(mes, m => { mes = m; desenhar(); });
    else if (b?.dataset.dia) { fundo.remove(); escolher(b.dataset.dia); }
  });
  desenhar();
}

export function listaDeCategorias(tipo, escolher) {
  const lista = o.categorias(app.dados, tipo, app.hoje());
  const fundo = folha('<input type="text" class="busca" placeholder="Buscar categoria"><div class="opcoes"></div>');
  const caixa = fundo.querySelector(".opcoes"), busca = fundo.querySelector(".busca");
  const mostrar = () => {
    const q = r.semAcento(busca.value);
    caixa.innerHTML = lista.filter(c => !q || r.semAcento(c["Categoria"]).includes(q) || r.semAcento(c["Grupo"]).includes(q))
      .map(c => `<button data-nome="${app.seguro(c["Categoria"])}">${app.seguro(c["Categoria"])}<small>${app.seguro(c["Grupo"])}</small></button>`).join("");
  };
  busca.addEventListener("input", mostrar);
  caixa.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (b) { fundo.remove(); escolher(b.dataset.nome); }
  });
  mostrar();
}

/** Liga o botão de data de uma folha; devolve a função que lê o dia escolhido. */
export function dataNaFolha(fundo, id, data, mudou) {
  const botao = fundo.querySelector(`#${id}`);
  botao.addEventListener("click", () => calendario(data, d => { data = d; botao.textContent = dataBR(d); mudou?.(); }));
  return () => data;
}

export const campoData = (id, rotulo, data) => `<div class="campo"><label>${rotulo}</label><button type="button" id="${id}">${dataBR(data)}</button></div>`;
export const escolha = (id, rotulo, opcoes, atual, vazio = "") => `<div class="campo"><label for="${id}">${rotulo}</label><select id="${id}">
  ${vazio ? `<option value="">${vazio}</option>` : ""}${opcoes.map(x => `<option ${x === atual ? "selected" : ""}>${app.seguro(x)}</option>`).join("")}</select></div>`;
export const texto = (id, rotulo, valor, extra = "") => `<div class="campo"><label for="${id}">${rotulo}</label><input id="${id}" type="text" autocomplete="off" value="${app.seguro(valor)}" ${extra}></div>`;
export const campoValor = (valor, rotulo = "Valor") => `<div class="campo valor"><label for="valor">${rotulo}</label><input id="valor" type="text" inputmode="decimal" placeholder="0,00" autocomplete="off" value="${valor}"></div>`;
export const numero = v => v ? v.toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "";
const contas = () => r.contas(app.dados);
const aplicacoes = () => app.dados["Aplicações"].map(a => a["Aplicação"]);

async function tentar(acao, depois = app.voltar) {
  try { await app.salvar(acao); depois(); }
  catch (e) { $(".aviso").textContent = e.message; $(".aviso").scrollIntoView({ block: "center" }); }
}

// ---------------------------------------------------------------- lançar e alterar
export function lancar(estado) {
  const TIPOS = [["Despesa", "Saída"], ["Receita", "Entrada"], ["Transf.", "Transf."]];
  const f = estado.f ??= { valor: "", data: app.hoje(), categoria: "", descricao: "", paguei: false, conta: "", forma: "", de: "", para: "" };
  estado.tipo ??= "Despesa";
  const tipo = estado.tipo === "Receita" ? "Entrada" : "Saída";
  let corpo = campoValor(f.valor) + campoData("data", "Data", f.data);
  if (estado.tipo === "Transf.") {
    corpo += escolha("de", "De", contas(), f.de, "Escolher") + escolha("para", "Para", contas(), f.para, "Escolher")
      + texto("descricao", "Descrição", f.descricao);
  } else {
    corpo += `<div class="campo"><label>Categoria</label><button type="button" id="categoria">${app.seguro(f.categoria || "Escolher")}</button></div>`
      + texto("descricao", "Descrição", f.descricao);
    if (!estado.id) corpo += `<div class="chips"><button type="button" data-paguei="1" aria-pressed="${f.paguei}">${tipo === "Entrada" ? "Já recebi" : "Já paguei"}</button>
      <button type="button" data-paguei="0" aria-pressed="${!f.paguei}">${tipo === "Entrada" ? "Vou receber" : "Vou pagar"}</button></div>`;
    corpo += escolha("conta", "Banco", contas(), f.conta, "Escolher") + escolha("forma", "Forma", o.FORMAS, f.forma, "Escolher");
  }
  corpo += `<p class="aviso" role="alert"></p><button class="principal" id="salvar">Salvar</button>
    ${estado.id ? "" : '<button class="ligacao" id="outro">Salvar e lançar outro</button>'}`;
  app.tela.innerHTML = `${topo(estado.id ? "Alterar" : "Lançar")}<main><section class="quadro formulario">
    ${estado.id ? "" : `<div class="tipos">${TIPOS.map(([t, nome]) => `<button type="button" data-tipo="${t}" aria-pressed="${t === estado.tipo}">${nome}</button>`).join("")}</div>`}
    ${corpo}</section></main>`;

  const guardar = () => todos(".formulario input, .formulario select").forEach(c => { f[c.id] = c.value; });
  const redesenhar = () => app.redesenhar();
  $("#voltar").addEventListener("click", app.voltar);
  todos("[data-tipo]").forEach(b => b.addEventListener("click", () => { guardar(); estado.tipo = b.dataset.tipo; f.categoria = ""; redesenhar(); }));
  todos("[data-paguei]").forEach(b => b.addEventListener("click", () => { guardar(); f.paguei = b.dataset.paguei === "1"; redesenhar(); }));
  $("#data").addEventListener("click", () => { guardar(); calendario(f.data, d => { f.data = d; redesenhar(); }); });
  $("#categoria")?.addEventListener("click", () => { guardar(); listaDeCategorias(tipo, c => { f.categoria = c; redesenhar(); }); });

  const acao = t => {
    if (estado.tipo === "Transf.") return o.transferir(t, f);
    // o mês do lançamento é o da própria data
    const c = { ...f, tipo, mes: r.mesDe(f.data) };
    if (estado.id) return o.alterar(t, estado.id, c);
    const id = o.lancar(t, c);
    if (f.paguei) o.confirmar(t, id, { data: f.data, conta: f.conta, forma: f.forma });
  };
  $("#salvar").addEventListener("click", () => { guardar(); tentar(acao); });
  $("#outro")?.addEventListener("click", () => {
    guardar();
    tentar(acao, () => { Object.assign(f, { valor: "", descricao: "", categoria: "" }); redesenhar(); });
  });
}

// ---------------------------------------------------------------- um lançamento: confirmar, desfazer, alterar, excluir
export function detalhe(estado) {
  const linha = app.dados["Lançamentos"].find(x => x["ID"] === estado.id);
  if (!linha) return app.voltar();
  const entrada = linha["Tipo"] === "Entrada";
  const f = estado.f ??= { valor: numero(linha["Orçado"]), data: app.hoje(), conta: linha["Conta"], forma: linha["Forma"] };
  const cabeca = `<b>${app.seguro(linha["Descrição"] || linha["Categoria"])}</b>
    <p class="leve">${app.seguro(linha["Categoria"])} · ${dataBR(linha["Data"])}</p>`;
  const parcela = linha["Contrato"] && linha["Parcela"], devolucao = linha["Contrato"] && !parcela && entrada;
  let corpo;
  if (linha["Contrato"]) corpo = `<p class="grande">${app.dinheiro(linha["Confirmado"] ? linha["Realizado"] : linha["Orçado"])}</p>
    ${linha["Confirmado"] ? `<p class="leve">Recebido em ${dataBR(linha["Data pagamento"])} · ${app.seguro(linha["Conta"])}</p>` : ""}
    <p class="aviso" role="alert"></p>
    ${parcela && !linha["Confirmado"] ? '<button class="principal" id="receber-parcela">Receber</button>' : ""}
    ${linha["Confirmado"] && (parcela || devolucao) ? '<button class="principal" id="desfazer-contrato">Desfazer o recebimento</button>' : ""}
    <button class="ligacao meio largo" id="contrato">Abrir o contrato</button>`;
  else if (linha["Confirmado"]) corpo = `<p class="grande">${app.dinheiro(linha["Realizado"])}</p>
    <p class="leve">${entrada ? "Recebido" : "Pago"} em ${dataBR(linha["Data pagamento"])} · ${app.seguro(linha["Conta"])}${linha["Forma"] ? " · " + linha["Forma"] : ""}</p>
    <p class="aviso" role="alert"></p><button class="principal" id="desfazer">Desfazer ${entrada ? "o recebimento" : "o pagamento"}</button>`;
  else corpo = campoValor(f.valor) + campoData("data", entrada ? "Data do recebimento" : "Data do pagamento", f.data)
    + escolha("conta", "Banco", contas(), f.conta, "Escolher") + escolha("forma", "Forma", o.FORMAS, f.forma, "Escolher")
    + `<p class="aviso" role="alert"></p><button class="principal" id="confirmar">Confirmar ${entrada ? "recebimento" : "pagamento"}</button>`;
  app.tela.innerHTML = `${topo(linha["Confirmado"] ? "Lançamento" : entrada ? "Receber" : "Pagar")}<main>
    <section class="quadro formulario">${cabeca}${corpo}</section>
    ${!linha["Contrato"] && !linha["Confirmado"] ? '<section class="quadro"><button class="item" id="alterar">Alterar</button><button class="item sai" id="excluir">Excluir</button></section>' : ""}</main>`;

  const guardar = () => todos(".formulario input, .formulario select").forEach(c => { f[c.id] = c.value; });
  $("#voltar").addEventListener("click", app.voltar);
  $("#data")?.addEventListener("click", () => { guardar(); calendario(f.data, d => { f.data = d; app.redesenhar(); }); });
  $("#confirmar")?.addEventListener("click", () => { guardar(); tentar(t => o.confirmar(t, linha["ID"], f)); });
  $("#contrato")?.addEventListener("click", () => app.ir({ nome: "contrato", id: linha["Contrato"] }));
  $("#receber-parcela")?.addEventListener("click", () => app.ir({ nome: "parcela", id: linha["Contrato"], numero: linha["Parcela"] }));
  $("#desfazer-contrato")?.addEventListener("click", () => {
    if (!confirm(parcela ? "Desfazer o recebimento desta parcela? Juros e capital voltam juntos, e ela fica a receber."
      : "Desfazer esta devolução de capital? O lançamento é apagado.")) return;
    tentar(t => parcela ? ct.desfazerParcela(t, linha["Contrato"], linha["Parcela"]) : ct.desfazerCapital(t, linha["ID"]));
  });
  $("#desfazer")?.addEventListener("click", () => { if (confirm("Desfazer? O saldo do banco volta.")) tentar(t => o.desfazer(t, linha["ID"])); });
  $("#excluir")?.addEventListener("click", () => {
    if (!confirm("Excluir este lançamento?")) return;
    app.excluir(t => o.excluir(t, linha["ID"])).then(app.voltar, e => alert(e.message));
  });
  $("#alterar")?.addEventListener("click", () => app.ir({
    nome: "lancar", id: linha["ID"], tipo: entrada ? "Receita" : "Despesa",
    f: { valor: numero(linha["Orçado"]), data: linha["Data"], categoria: linha["Categoria"],
      descricao: linha["Descrição"], conta: linha["Conta"], forma: linha["Forma"] },
  }, true));
}

// ---------------------------------------------------------------- somar os valores tocados
export const CALCULADORA = '<button id="somar" aria-label="Somar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01"/></svg></button>';
let soma = null; // { tela, marcados }: ligada só na tela em que foi aberta
/** As linhas com data-soma passam a marcar e somar, em vez de abrir. */
export function ligarSoma(tela) {
  if (soma && soma.tela !== tela) soma = null;
  const botao = $("#somar"), meio = $("main");
  botao.setAttribute("aria-pressed", Boolean(soma));
  botao.addEventListener("click", () => { soma = soma ? null : { tela, marcados: new Map() }; app.redesenhar(); });
  if (!soma) return;
  meio.classList.add("somando");
  const caixa = Object.assign(document.createElement("div"), { className: "somabox" });
  caixa.setAttribute("role", "status");
  caixa.innerHTML = '<span><small></small><b></b></span><button type="button">Fechar</button>';
  app.tela.append(caixa);
  caixa.querySelector("button").addEventListener("click", () => { soma = null; app.redesenhar(); });
  const linhas = todos("[data-soma]");
  const mostrar = () => {
    let total = 0, n = 0;
    linhas.forEach((l, i) => {
      const marcada = soma.marcados.has(i);
      l.classList.toggle("marcada", marcada);
      l.setAttribute("aria-pressed", marcada);
      if (marcada) { total += soma.marcados.get(i); n++; }
    });
    total = r.centavos(total);
    caixa.querySelector("small").textContent = n ? `${n} ${n === 1 ? "marcado" : "marcados"}` : "Toque nos valores";
    caixa.querySelector("b").textContent = app.dinheiro(total);
  };
  meio.addEventListener("click", e => {
    const l = e.target.closest("[data-soma]");
    if (!l) return;
    e.stopPropagation();
    const i = linhas.indexOf(l);
    if (soma.marcados.has(i)) soma.marcados.delete(i);
    else soma.marcados.set(i, Number(l.dataset.soma));
    mostrar();
  }, true);
  mostrar();
}

// ---------------------------------------------------------------- busca em todos os meses
export const LUPA = '<button id="buscar" aria-label="Buscar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5"/></svg></button>';
export function transferencia(estado) {
  const linha = app.dados["Transferências"].find(x => x["ID"] === estado.id);
  if (!linha) return app.voltar();
  const f = estado.f ??= { valor: numero(linha["Valor"]), data: linha["Data"], de: linha["De"], para: linha["Para"], descricao: linha["Descrição"] || "" };
  app.tela.innerHTML = `${topo("Alterar transferência")}<main><section class="quadro formulario">
    ${campoValor(f.valor)}${campoData("data", "Data", f.data)}${escolha("de", "De", contas(), f.de)}${escolha("para", "Para", contas(), f.para)}${texto("descricao", "Descrição", f.descricao)}
    <p class="aviso" role="alert"></p><button class="principal" id="gravar">Guardar</button>
    <button class="ligacao sai" id="apagar">Excluir transferência</button></section></main>`;
  const guardar = () => todos(".formulario input, .formulario select").forEach(c => { f[c.id] = c.value; });
  $("#voltar").addEventListener("click", app.voltar);
  $("#data").addEventListener("click", () => { guardar(); calendario(f.data, d => { f.data = d; app.redesenhar(); }); });
  $("#gravar").addEventListener("click", () => { guardar(); tentar(t => o.alterarTransferencia(t, linha["ID"], f)); });
  $("#apagar").addEventListener("click", () => {
    if (confirm("Excluir esta transferência?")) app.excluir(t => o.excluirRegistro(t, "Transferências", linha["ID"])).then(app.voltar, e => alert(e.message));
  });
}

// lista dos bancos com o saldo de cada um; "Todos" é a soma
function escolherBanco(atual, escolher) {
  const itens = [["", "Todos", r.saldoTotal(app.dados)], ...contas().map(c => [c, c, r.saldo(app.dados, c)])];
  const fundo = folha(`<b>Escolher o banco</b><div class="lista-bancos">${itens.map(([valor, nome, saldo]) =>
    `<button type="button" data-conta="${app.seguro(valor)}" aria-pressed="${valor === atual}"><span>${app.seguro(nome)}</span><span class="${saldo < 0 ? "sai" : ""}">${app.dinheiro(saldo)}</span></button>`).join("")}</div>`);
  // abre logo abaixo do botão que foi tocado
  fundo.classList.add("alto");
  fundo.style.paddingTop = `${$("#escolher-banco").getBoundingClientRect().bottom - fundo.getBoundingClientRect().top + 6}px`;
  fundo.querySelectorAll("[data-conta]").forEach(b => b.addEventListener("click", () => { fundo.remove(); escolher(b.dataset.conta); }));
}

function detalheDoExtrato(m) {
  const [aba, chave] = m.origem;
  if (aba === "Lançamentos") {
    const l = app.dados[aba].find(x => x["ID"] === chave);
    return [l["Categoria"], l["Forma"]].filter(Boolean).join(" · ");
  }
  return { "Faturas": "Fatura do cartão", "Ajustes de Saldo": "", "Reembolsos": "Reembolso", "Transferências": "entre contas" }[aba] ?? "Investimentos";
}

export function extrato(estado) {
  const t = app.dados, mes = estado.mes ??= r.mesDe(app.hoje()), conta = estado.conta || "";
  const { linhas, fim } = o.extrato(t, conta ? [conta] : contas(), mes);
  const anterior = r.centavos(fim - linhas.reduce((s, m) => s + m.valor, 0));
  // em "Todos", a transferência entre os próprios bancos não é entrada nem saída
  const contam = linhas.filter(m => conta || m.origem[0] !== "Transferências");
  const entradas = r.centavos(contam.reduce((s, m) => s + Math.max(m.valor, 0), 0));
  const saidas = r.centavos(contam.reduce((s, m) => s - Math.min(m.valor, 0), 0));
  const cabeca = topo("Extrato", `<span>${CALCULADORA}</span>`);
  app.tela.innerHTML = `${estado.naBarra ? cabeca.replace(/<button id="voltar">.*?<\/button>/, "<span></span>") : cabeca}<main><section class="quadro">
    <div class="filtro-extrato"><button type="button" id="escolher-banco" class="escolher">${app.seguro(conta || "Todos")} ▾</button>${botaoMes(app.nomeDoMes(mes))}</div>
    ${conta ? '<button class="ligacao meio largo" id="ajustar">Ajustar saldo com o banco</button>' : ""}
      <div class="resumo-extrato"><span>Entradas <b class="entra">${app.dinheiro(entradas)}</b></span>
      <span>Saídas <b class="sai">${app.dinheiro(saidas)}</b></span><span>Saldo final <b>${app.dinheiro(fim)}</b></span></div></section>
    <section class="quadro extrato">
      <div class="colunas titulo"><span>Data</span><span>Descrição</span><span>Entrada</span><span>Saída</span><span>Saldo</span></div>
      <div class="linha anterior"><span>Saldo no fim de ${app.nomeDoMes(r.mesMais(mes, -1)).toLowerCase()}</span><b>${app.dinheiro(anterior)}</b></div>
      ${linhas.map((m, i) => `<button class="colunas registro" data-i="${i}" data-soma="${m.valor}">
      <span>${app.diaMes(m.data)}</span><span>${app.seguro(m.descricao)}<small>${app.seguro([detalheDoExtrato(m), conta ? "" : m.conta].filter(Boolean).join(" · "))}</small></span>
      <span class="entra">${m.valor > 0 ? app.dinheiro(m.valor) : ""}</span><span class="sai">${m.valor < 0 ? app.dinheiro(-m.valor) : ""}</span><span>${app.dinheiro(m.saldo)}</span></button>`).join("")
      || '<p class="leve">Sem movimentos neste mês.</p>'}</section></main>`;
  $("#voltar")?.addEventListener("click", app.voltar);
  $("#escolher-mes").addEventListener("click", () => roleta(mes, m => { estado.mes = m; app.redesenhar(); }));
  $("#escolher-banco").addEventListener("click", () => escolherBanco(conta, c => { estado.conta = c; app.redesenhar(); }));
  $("#ajustar")?.addEventListener("click", () => ajuste(conta, app.redesenhar));
  ligarSoma(`extrato ${mes} ${conta}`);
  todos("[data-i]").forEach(b => b.addEventListener("click", () => {
    const [aba, chave] = linhas[Number(b.dataset.i)].origem;
    if (aba === "Lançamentos") return app.ir({ nome: "detalhe", id: chave });
    if (aba === "Reembolsos") {
      if (confirm("Desfazer este reembolso?")) app.salvar(x => o.desfazerReembolso(x, chave)).then(app.redesenhar, e => alert(e.message));
      return;
    }
    if (aba === "Transferências") return app.ir({ nome: "transferencia", id: chave });
    const nomes = { "Ajustes de Saldo": "este ajuste de saldo", "Mov Aplicações": "este movimento da aplicação" };
    if (!nomes[aba]) return alert("Este movimento não pode ser desfeito aqui.");
    if (confirm(`Excluir ${nomes[aba]}?`)) app.excluir(x => o.excluirRegistro(x, aba, chave)).then(app.redesenhar, e => alert(e.message));
  }));
}

/** Pelo botão +: primeiro qual banco, depois quanto há nele. */
export function ajustarPeloMais(depois) {
  const bancos = r.contas(app.dados);
  if (!bancos.length) return alert("Cadastre um banco primeiro, em Mais → Bancos.");
  if (bancos.length === 1) return ajuste(bancos[0], depois);
  const fundo = folha(`<b>Ajustar o saldo de qual banco?</b>${bancos.map((c, i) =>
    `<button type="button" class="item" data-banco="${i}">${app.seguro(c)} · ${app.dinheiro(r.saldo(app.dados, c))}</button>`).join("")}`);
  fundo.querySelectorAll("[data-banco]").forEach(b => b.addEventListener("click", () => { fundo.remove(); ajuste(bancos[Number(b.dataset.banco)], depois); }));
}

function ajuste(conta, depois) {
  const hoje = app.hoje();
  const fundo = folha(`<b>Ajustar ${app.seguro(conta)}</b><p class="leve" id="noapp"></p>
    <div class="campo"><label for="nobanco">Quanto há no banco</label><input id="nobanco" type="text" inputmode="decimal" autocomplete="off"></div>
    ${campoData("dia", "Data", hoje)}<p class="leve" id="previa"></p><button class="principal" id="gravar">Ajustar</button>`);
  const campo = fundo.querySelector("#nobanco"), previa = fundo.querySelector("#previa");
  const mostrar = () => {
    const atual = r.saldo(app.dados, conta, dia());
    fundo.querySelector("#noapp").textContent = `No app, em ${dataBR(dia())}: ${app.dinheiro(atual)}`;
    try { previa.textContent = `Será lançado um ajuste de ${app.dinheiro(r.centavos(o.lerValor(campo.value) - atual))}`; }
    catch { previa.textContent = ""; }
  };
  const dia = dataNaFolha(fundo, "dia", hoje, () => mostrar());
  campo.addEventListener("input", mostrar);
  mostrar();
  fundo.querySelector("#gravar").addEventListener("click", async () => {
    try { await app.salvar(t => o.ajustarSaldo(t, conta, campo.value, dia())); fundo.remove(); depois(); }
    catch (e) { previa.textContent = e.message; }
  });
}

