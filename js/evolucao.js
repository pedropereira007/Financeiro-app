// Evolução: juros e capital mês a mês, com a projeção do que está contratado.
import * as r from "./regras.js";
import * as c from "./contratos.js";
import { botaoMes, roleta, CALCULADORA, ligarSoma } from "./telas.js";

let app;
export const ligar = contexto => { app = contexto; };

const somarMeses = (mes, n) => {
  const t = Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5)) - 1 + n;
  return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, "0")}`;
};
const soma = valores => r.centavos(valores.reduce((s, v) => s + (v || 0), 0));

/** Os 12 meses do ano: juros (recebido e a receber) e capital emprestado no fim do mês. */
export function meses(t, ano, hoje) {
  const atual = r.mesDe(hoje), contratos = t["Contratos"], ativos = contratos.filter(k => k["Situação"] !== "Renegociado");
  const linhas = t["Lançamentos"].filter(l => l["Contrato"]);
  return Array.from({ length: 12 }, (_, i) => {
    const mes = `${ano}-${String(i + 1).padStart(2, "0")}`, fim = `${mes}-31`, futuro = mes > atual;
    const juros = linhas.filter(l => l["Parte"] === "Juros" && l["Mês"] === mes);
    const recebido = soma(juros.filter(l => l["Confirmado"]).map(l => l["Realizado"]));
    let aReceber = soma(juros.filter(l => !l["Confirmado"]).map(l => l["Orçado"]));
    // "Só juros" só tem parcela criada até o mês que vem: dali até 12 meses, repete os juros
    if (mes > somarMeses(atual, 1) && mes <= somarMeses(atual, 12)) {
      aReceber = soma([aReceber, ...ativos.filter(k => k["Tipo"] === "Só juros")
        .map(k => c.saldoDevedor(t, k["ID"]) * (k["Taxa (% ao mês)"] || 0) / 100),
        ...ativos.filter(k => k["Tipo"] === "Combinado juros" && c.saldoDevedor(t, k["ID"]) > 0).map(k => k["Valor do mês"])]);
    }
    let capital;
    if (futuro) {
      // o que se deve hoje, menos as parcelas que vencem até lá
      const volta = linhas.filter(l => l["Parte"] === "Capital" && !l["Confirmado"] && l["Mês"] >= atual && l["Mês"] <= mes);
      capital = Math.max(0, soma([...ativos.map(k => c.saldoDevedor(t, k["ID"])), -soma(volta.map(l => l["Orçado"]))]));
    } else if (mes === atual) {
      // o mês corrente é o que se deve hoje, igual à tela Juros e capital
      capital = soma(ativos.map(k => c.saldoDevedor(t, k["ID"])));
    } else {
      // contrato sem a data do empréstimo: conta um mês antes da 1ª parcela
      const desde = k => k["Emprestado em"] || (k["1ª parcela"] ? `${somarMeses(r.mesDe(k["1ª parcela"]), -1)}${k["1ª parcela"].slice(7)}` : "");
      capital = soma(contratos.filter(k => desde(k) <= fim
        && !contratos.some(novo => novo["Anterior"] === k["ID"] && desde(novo) <= fim)).map(k => c.saldoDevedor(t, k["ID"], fim)));
    }
    const parcelas = linhas.filter(l => l["Parte"] === "Capital" && l["Tipo"] === "Entrada" && l["Mês"] === mes);
    const devolvido = soma(parcelas.filter(l => l["Confirmado"]).map(l => l["Realizado"]));
    const aDevolver = soma(parcelas.filter(l => !l["Confirmado"]).map(l => l["Orçado"]));
    return { mes, futuro, recebido, aReceber, capital, devolvido, aDevolver };
  });
}

const inteiro = v => Math.round(v).toLocaleString("pt-BR");
/** Até 12 barras com o valor em cima; cada barra é uma pilha de [valor, classe]. */
export function grafico(pilhas, nomes, rotulo) {
  const maior = Math.max(1, ...pilhas.map(p => soma(p.map(x => x[0])))), base = 168, alto = 108;
  const passo = 336 / Math.max(pilhas.length, 6), largura = Math.min(24, passo * 0.64);
  const barras = pilhas.map((pilha, i) => {
    const x = i * passo + (passo - largura) / 2;
    let y = base;
    const partes = pilha.filter(([v]) => v > 0).map(([v, classe]) => {
      const h = Math.max(2, v / maior * alto);
      y -= h;
      return `<rect class="${classe}" x="${x}" y="${y}" width="${largura}" height="${h}" rx="2"/>`;
    }).join("");
    const total = soma(pilha.map(x => x[0]));
    return `<g data-soma="${total}"><rect class="alvo" x="${i * passo}" y="0" width="${passo}" height="188" rx="6"/>${partes}${total > 0 ? `<text class="valor" transform="translate(${x + largura / 2 + 3.5} ${y - 4}) rotate(-90)">${inteiro(total)}</text>` : ""}
      <text class="nome" x="${x + largura / 2}" y="${base + 14}">${nomes[i]}</text></g>`;
  }).join("");
  return `<svg class="evolucao" viewBox="0 0 336 188" role="img" aria-label="${rotulo}"><path d="M0 ${base}H336"/>${barras}</svg>`;
}

export function evolucao(estado) {
  const hoje = app.hoje(), ano = estado.ano ??= Number(hoje.slice(0, 4));
  const lista = meses(app.dados, ano, hoje);
  const nomes = lista.map(m => app.nomeDoMes(m.mes).slice(0, 3).toLowerCase());
  const recebido = soma(lista.map(m => m.recebido)), aReceber = soma(lista.map(m => m.aReceber));
  const devolvido = soma(lista.map(m => m.devolvido)), aDevolver = soma(lista.map(m => m.aDevolver));
  const totais = itens => `<div class="totais-do-ano">${itens.map(([nome, v]) => `<div data-soma="${v}"><small>${nome}</small><b>${app.dinheiro(v)}</b></div>`).join("")}</div>`;
  const legenda = itens => `<p class="legenda">${itens.map(([classe, nome]) => `<span><i class="${classe}"></i>${nome}</span>`).join("")}</p>`;
  app.tela.innerHTML = `<header class="topo"><button id="voltar"><b>‹ Voltar</b></button>${botaoMes(ano)}${CALCULADORA}</header><main>
    <section class="quadro"><b>Juros por mês</b>${legenda([["juros", "Recebido"], ["juros previsto", "A receber"]])}
      ${grafico(lista.map(m => [[m.recebido, "juros"], [m.aReceber, "juros previsto"]]), nomes, `Juros por mês em ${ano}`)}
      ${totais([[`Juros recebidos em ${ano}`, recebido], [`Juros a receber em ${ano}`, aReceber], [`Juros total de ${ano}`, soma([recebido, aReceber])]])}</section>
    <section class="quadro"><b>Capital emprestado no fim do mês</b>${legenda([["capital", "Já aconteceu"], ["capital previsto", "Projeção"]])}
      ${grafico(lista.map(m => [[m.capital, m.futuro ? "capital previsto" : "capital"]]), nomes, `Capital emprestado por mês em ${ano}`)}
      ${totais([[`Capital recebido em ${ano}`, devolvido], [`Capital a receber em ${ano}`, aDevolver], [`Capital total de ${ano}`, soma([devolvido, aDevolver])]])}</section>
    <p class="leve meio">A projeção considera que todos pagam em dia e que não entra contrato novo.</p></main>`;
  app.tela.querySelector("#voltar").addEventListener("click", app.voltar);
  app.tela.querySelector("#escolher-mes").addEventListener("click", () => roleta(ano, a => { estado.ano = a; app.redesenhar(); }));
  ligarSoma(`evolucao:${ano}`);
}
