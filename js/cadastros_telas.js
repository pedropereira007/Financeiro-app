// Bancos e categorias.
import * as r from "./regras.js";
import * as cad from "./cadastros.js";
import { escolha, texto, numero, topo } from "./telas.js";

let app;
export const ligar = contexto => { app = contexto; };

const $ = s => app.tela.querySelector(s);
const todos = s => [...app.tela.querySelectorAll(s)];
const pintar = (titulo, corpo, direita) => {
  app.tela.innerHTML = `${topo(titulo, direita)}<main>${corpo}</main>`;
  $("#voltar").addEventListener("click", app.voltar);
};
const titulos = { "Contas": "Bancos", "Categorias": "Categorias" };

export function listaDe(estado) {
  const t = app.dados, que = estado.que;
  const itens = que === "Contas"
    ? t["Contas"].map(c => [c["Conta"], `saldo ${app.dinheiro(r.saldo(t, c["Conta"]))}`])
    : [...t["Categorias"]].sort((a, b) => (a["Tipo"] !== "Entrada") - (b["Tipo"] !== "Entrada") || r.semAcento(a["Categoria"]).localeCompare(r.semAcento(b["Categoria"])))
      .map(c => [c["Categoria"], c["Tipo"]]);
  pintar(titulos[que], `<section class="quadro lista">${itens.map(([nome, abaixo]) =>
    `<button class="opcao" data-nome="${app.seguro(nome)}"><span>${app.seguro(nome)}<small>${app.seguro(abaixo)}</small></span><i>›</i></button>`).join("")
    || '<p class="leve">Nada cadastrado.</p>'}</section>`, '<button id="novo-item" aria-label="Novo">+</button>');
  todos("[data-nome]").forEach(b => b.addEventListener("click", () => app.ir({ nome: "cadastro", que, atual: b.dataset.nome })));
  $("#novo-item").addEventListener("click", () => app.ir({ nome: "cadastro", que }));
}

export function cadastro(estado) {
  const t = app.dados, { que, atual } = estado, banco = que === "Contas";
  const singular = banco ? "banco" : "categoria";
  if (!estado.f) {
    if (banco) estado.f = { nome: atual || "", base: numero(t["Contas"].find(x => x["Conta"] === atual)?.["Saldo base"]) };
    else {
      const c = atual ? cad.categoria(t, atual) : { "Grupo": "", "Tipo": "Saída" };
      estado.f = { nome: atual || "", grupo: c["Grupo"], tipo: c["Tipo"] };
    }
  }
  const f = estado.f;
  const campos = texto("nome", "Nome", f.nome) + (banco
    ? texto("base", "Saldo base", f.base, 'inputmode="decimal"') + '<p class="leve">O que o banco tinha antes do primeiro lançamento.</p>'
    : atual ? "" : escolha("tipo", "Tipo", ["Saída", "Entrada"], f.tipo));
  const emUso = !banco && atual && cad.categoriaEmUso(t, atual);
  const destinos = emUso ? t["Categorias"].filter(c => c["Tipo"] === f.tipo && c["Categoria"] !== atual).map(c => c["Categoria"]) : [];
  pintar(atual ? `Alterar ${singular}` : banco ? "Novo banco" : "Nova categoria", `<section class="quadro formulario">${campos}
    <p class="aviso" role="alert"></p><button class="principal" id="salvar">Salvar</button></section>
    ${atual ? `<section class="quadro formulario">${emUso ? '<p class="leve">Essa categoria está em uso. Para excluir, escolha para onde vão os lançamentos.</p>'
      + escolha("destino", "Mover para", destinos, f.destino, "Escolher") : ""}<button class="item sai" id="excluir">Excluir ${singular}</button></section>` : ""}`);
  const guardar = () => todos(".formulario input, .formulario select").forEach(x => { f[x.id] = x.value; });
  const tentar = async (acao, como = app.salvar) => {
    try { await como(acao); app.voltar(); }
    catch (e) { $(".aviso").textContent = e.message; $(".aviso").scrollIntoView({ block: "center" }); }
  };
  $("#salvar").addEventListener("click", () => {
    guardar();
    tentar(x => (banco ? cad.salvarConta : cad.salvarCategoria)(x, atual, f));
  });
  $("#excluir")?.addEventListener("click", () => {
    guardar();
    if (!confirm(`Excluir ${atual}?`)) return;
    tentar(x => (banco ? cad.excluirConta : cad.excluirCategoria)(x, atual, f.destino), app.excluir);
  });
}
