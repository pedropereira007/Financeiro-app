// O contrato em PDF, para mandar pelo celular. Escrito à mão: o app não usa biblioteca nem internet.
import * as c from "./contratos.js";

const dinheiro = v => (v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const data = d => d ? d.split("-").reverse().join("/") : "";
// a fonte do PDF só conhece o alfabeto ocidental; o que passar disso vira "?"
const limpar = s => String(s ?? "").normalize("NFC").replace(/[^\x20-\x7e\xa0-\xff]/g, "?").replace(/[\\()]/g, "\\$&");
// largura dos números na Helvetica, para alinhar à direita
const largura = (s, tamanho) => [...s].reduce((x, l) => x + (/\d/.test(l) ? 556 : l === "-" ? 333 : /[.,/ ]/.test(l) ? 278 : 600), 0) * tamanho / 1000;

const VERDE = "0.055 0.31 0.27", CINZA = "0.42 0.46 0.44", PRETO = "0.08 0.14 0.12", TRACO = "0.86 0.88 0.87";

export function montarPdf(t, id, hoje) {
  const k = c.contratoDe(t, id), lista = c.parcelas(t, id), tipo = k["Tipo"];
  const paginas = [];
  let p, y;
  const texto = (x, s, { tamanho = 10, negrito = false, cor = PRETO, direita = false } = {}) =>
    p.push(`BT /F${negrito ? 2 : 1} ${tamanho} Tf ${cor} rg ${(direita ? x - largura(String(s), tamanho) : x).toFixed(1)} ${y} Td (${limpar(s)}) Tj ET`);
  const traco = () => p.push(`${TRACO} RG 40 ${y - 5} m 555 ${y - 5} l S`);

  const colunas = [...(c.soCapital(tipo) ? [] : [["Juros", x => x.juros]]), ...(c.semPrazo(tipo) ? [] : [["Capital", x => x.capital]]),
    ...(tipo === "Capital e juros" ? [["Total", x => x.valor]] : [])];
  const posicao = i => 450 - (colunas.length - 1 - i) * 90;
  const titulos = () => {
    texto(40, "Parcela", { negrito: true, cor: CINZA });
    texto(95, "Vencimento", { negrito: true, cor: CINZA });
    colunas.forEach(([nome], i) => texto(posicao(i) - (nome === "Capital" ? 36 : 28), nome, { negrito: true, cor: CINZA }));
    texto(470, "Situação", { negrito: true, cor: CINZA });
    traco();
    y -= 20;
  };
  const pagina = () => { paginas.push(p = []); y = 800; };
  const cabe = () => { if (y < 60) { pagina(); titulos(); } };

  pagina();
  p.push(`${VERDE} rg 0 772 595 70 re f`);
  texto(40, `${c.codigo(id)} · ${k["Nome"]}`, { tamanho: 18, negrito: true, cor: "1 1 1" });
  y = 782;
  texto(40, `Emitido em ${data(hoje)}`, { cor: "1 1 1" });
  y = 748;
  const resumo = [["Tipo", tipo], ["Capital", `R$ ${dinheiro(k["Capital"])}`],
    ...(c.combinado(tipo) ? [["Valor do mês", `R$ ${dinheiro(k["Valor do mês"])}`]] : tipo === "Só capital" ? [] : [["Taxa", `${String(k["Taxa (% ao mês)"]).replace(".", ",")}% ao mês`]]),
    ...(k["Emprestado em"] ? [["Emprestado em", data(k["Emprestado em"])]] : []),
    k["Situação"] === "Renegociado" ? ["Situação", "Renegociado"] : ["Saldo devedor", `R$ ${dinheiro(c.saldoDevedor(t, id))}`]];
  for (const [nome, valor] of resumo) {
    texto(40, nome, { cor: CINZA });
    texto(140, valor, { negrito: true });
    y -= 16;
  }
  y -= 14;
  titulos();
  const SITUACAO = { "Recebida": "Recebida", "Recebida antes": "Recebida", "Parcial": "Em parte" };
  for (const x of lista) {
    cabe();
    const atrasada = x.data < hoje && (x.situacao === "A receber" || x.situacao === "Parcial");
    texto(40, k["Parcelas"] ? `${x.numero}/${k["Parcelas"]}` : String(x.numero));
    texto(95, data(x.data));
    colunas.forEach(([, valor], i) => texto(posicao(i), dinheiro(valor(x)), { direita: true }));
    texto(470, SITUACAO[x.situacao] || (atrasada ? "Atrasada" : "A receber"), { cor: atrasada ? "0.64 0.18 0.18" : PRETO });
    traco();
    y -= 18;
  }
  cabe();
  texto(40, "Total", { negrito: true });
  colunas.forEach(([, valor], i) => texto(posicao(i), dinheiro(lista.reduce((s, x) => s + valor(x), 0)), { direita: true, negrito: true }));

  // capital que andou fora das parcelas
  const fora = c.semPrazo(tipo)
    ? c.passos(t, id).map(e => [e["Data"], e["Tipo"], e["Valor"]])
    : c.linhasDoContrato(t, id).filter(l => !l["Parcela"] && l["Confirmado"]).map(l => [l["Data pagamento"] || l["Data"], "Devolveu capital", l["Realizado"]]);
  if (fora.length) {
    y -= 30;
    cabe();
    texto(40, "Movimentos de capital", { negrito: true });
    y -= 18;
    for (const [quando, oque, valor] of fora) {
      cabe();
      texto(40, data(quando));
      texto(130, oque);
      texto(450, dinheiro(valor), { direita: true });
      y -= 16;
    }
  }
  const nome = `${c.codigo(id)} ${k["Nome"]}`.replace(/[\\/:*?"<>|]/g, " ").trim();
  return new File([arquivo(paginas)], `Contrato ${nome}.pdf`, { type: "application/pdf" });
}

/** Junta as páginas num PDF; cada caractere vira um byte. */
function arquivo(paginas) {
  const objetos = ["<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Count ${paginas.length} /Kids [${paginas.map((_, i) => `${5 + i * 2} 0 R`).join(" ")}] >>`,
    ...["Helvetica", "Helvetica-Bold"].map(f => `<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`)];
  paginas.forEach((comandos, i) => {
    const corpo = comandos.join("\n");
    objetos.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`,
      `<< /Length ${corpo.length} >>\nstream\n${corpo}\nendstream`);
  });
  let pdf = "%PDF-1.4\n";
  const posicoes = objetos.map((o, i) => {
    const aqui = pdf.length;
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return aqui;
  });
  const indice = pdf.length;
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${posicoes.map(n => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${indice}\n%%EOF`;
  return Uint8Array.from(pdf, l => l.charCodeAt(0));
}
