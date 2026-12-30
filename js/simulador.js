// Simulador: quanto o dinheiro vai ser numa data futura, se continuar emprestado.
import * as r from "./regras.js";
import * as c from "./contratos.js";
import { texto, numero, roleta } from "./telas.js";
import { grafico } from "./evolucao.js";

let app;
export const ligar = contexto => { app = contexto; };

/** "50.000,00", "4,5" ou "4.5" */
export const ler = s => {
  s = String(s).replace(/[^\d.,]/g, "");
  if (s.includes(",") || /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  return Number(s) || 0;
};
const contar = (de, ate) => (Number(ate.slice(0, 4)) - Number(de.slice(0, 4))) * 12 + Number(ate.slice(5)) - Number(de.slice(5));
const somarMeses = (mes, n) => {
  const t = Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5)) - 1 + n;
  return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, "0")}`;
};

/** Mês a mês: o total no fim de cada um. A posição 0 é hoje. */
export function simular({ inicio, taxa, aporte, reinvestir }, n) {
  let aplicado = inicio, guardado = 0;
  const lista = [{ total: inicio, colocado: inicio }];
  for (let i = 1; i <= n; i++) {
    const juros = aplicado * taxa / 100;
    if (reinvestir) aplicado += juros;
    else guardado += juros;
    aplicado += aporte;
    lista.push({ total: r.centavos(aplicado + guardado), colocado: r.centavos(inicio + aporte * i) });
  }
  return lista;
}

/** Começa do que está emprestado hoje, com a taxa média dos contratos. */
function partida(t) {
  const abertos = t["Contratos"].filter(k => k["Situação"] !== "Renegociado")
    .map(k => {
      const saldo = c.saldoDevedor(t, k["ID"]);
      // no combinado de juros a taxa é o que o valor do mês representa sobre o que se deve
      return { saldo, taxa: k["Tipo"] === "Combinado juros" ? (saldo ? k["Valor do mês"] / saldo * 100 : 0) : k["Taxa (% ao mês)"] || 0 };
    });
  const capital = r.centavos(abertos.reduce((s, x) => s + x.saldo, 0));
  const taxa = capital ? Math.round(abertos.reduce((s, x) => s + x.saldo * x.taxa, 0) / capital * 100) / 100 : 0;
  return { capital, taxa };
}

export function simulador(estado) {
  const atual = r.mesDe(app.hoje()), base = partida(app.dados);
  const f = estado.f ??= { inicio: numero(base.capital), taxa: String(base.taxa).replace(".", ","), aporte: "", meta: "",
    ate: `${Number(atual.slice(0, 4)) + 1}-12`, reinvestir: true };
  const nomeCurto = m => `${app.nomeDoMes(m).split(" ")[0].toLowerCase()} de ${m.slice(0, 4)}`;
  app.tela.innerHTML = `<header class="topo"><button id="voltar"><b>‹ Voltar</b></button>Simulador<span></span></header><main>
    <section class="quadro formulario">
      ${texto("inicio", "Começa com", f.inicio, 'inputmode="decimal" placeholder="0,00"')}
      ${texto("taxa", "Taxa ao mês (%)", f.taxa, 'inputmode="decimal" placeholder="0,00"')}
      <div class="campo"><label>Até quando</label><button type="button" id="ate">${nomeCurto(f.ate)}</button></div>
      ${texto("aporte", "Aporte por mês", f.aporte, 'inputmode="decimal" placeholder="0,00"')}
      <p class="leve">O que fazer com os juros</p>
      <div class="segmentos">${[["Guardar", false], ["Emprestar de novo", true]].map(([nome, v]) =>
        `<button type="button" data-reinvestir="${v}" aria-pressed="${v === f.reinvestir}">${nome}</button>`).join("")}</div>
      ${texto("meta", "Quero chegar a", f.meta, 'inputmode="decimal" placeholder="opcional"')}
    </section>
    <div id="resultado"></div></main>`;

  const calcular = () => {
    const dados = { inicio: ler(f.inicio), taxa: ler(f.taxa), aporte: ler(f.aporte), reinvestir: f.reinvestir };
    const n = Math.max(0, contar(atual, f.ate)), lista = simular(dados, n), fim = lista[n];
    // até 12 meses, uma barra por mês; depois, uma por dezembro e a do mês escolhido
    let pontos = lista.map((x, i) => ({ ...x, mes: somarMeses(atual, i) })).filter((x, i) => i && (n <= 12 || i === n || x.mes.endsWith("-12")));
    const passo = Math.ceil(pontos.length / 12);
    pontos = pontos.filter((_, i) => (pontos.length - 1 - i) % passo === 0);
    const nomes = pontos.map(p => n <= 12 ? app.nomeDoMes(p.mes).slice(0, 3).toLowerCase() : p.mes.endsWith("-12") ? p.mes.slice(0, 4) : `${app.nomeDoMes(p.mes).slice(0, 3).toLowerCase()}/${p.mes.slice(2, 4)}`);
    let meta = "";
    if (ler(f.meta)) {
      const quando = simular(dados, 600).findIndex(x => x.total >= ler(f.meta));
      meta = `<section class="quadro"><p class="leve meio">Você chega a ${app.dinheiro(ler(f.meta))}</p><p class="meio"><b>${
        quando < 0 ? "nunca, com esses valores" : quando === 0 ? "já chegou" : `em ${nomeCurto(somarMeses(atual, quando))}`}</b></p></section>`;
    }
    app.tela.querySelector("#resultado").innerHTML = n ? `
      <section class="quadro"><p class="leve meio">Em ${nomeCurto(f.ate)}</p><p class="grande meio entra">${app.dinheiro(fim.total)}</p>
        <div class="totais-do-ano dois-totais"><div><small>Você colocou</small><b>${app.dinheiro(fim.colocado)}</b></div>
        <div><small>Veio de juros</small><b>${app.dinheiro(r.centavos(fim.total - fim.colocado))}</b></div></div></section>
      ${meta}
      <section class="quadro"><b>Como vai crescendo</b>${grafico(pontos.map(p => [[p.total, "capital"]]), nomes, "Total ao longo do tempo")}</section>
      <p class="leve meio">É uma estimativa: supõe o dinheiro sempre emprestado, na mesma taxa, sem atraso nem calote. Na prática tende a ser menos.</p>`
      : '<p class="leve meio">Escolha um mês depois de hoje.</p>';
  };

  app.tela.querySelector("#voltar").addEventListener("click", app.voltar);
  app.tela.querySelectorAll(".formulario input").forEach(x => x.addEventListener("input", () => { f[x.id] = x.value; calcular(); }));
  app.tela.querySelector("#ate").addEventListener("click", () => roleta(f.ate, m => { f.ate = m; app.redesenhar(); }));
  app.tela.querySelectorAll("[data-reinvestir]").forEach(b => b.addEventListener("click", () => { f.reinvestir = b.dataset.reinvestir === "true"; app.redesenhar(); }));
  calcular();
}
