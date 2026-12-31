// Mais → Ajuda: perguntas e respostas guardadas no app, sem internet.
import { semAcento } from "./regras.js";
import { topo } from "./telas.js";

let app;
export const ligar = contexto => { app = contexto; };

// ao mudar um botão ou um nome no app, corrigir a resposta aqui
const PERGUNTAS = [
  ["Começando", [
    ["Como instalo o app no iPhone?", "Abra o endereço no Safari, toque em Compartilhar e depois em Adicionar à Tela de Início."],
    ["Como cadastro um banco?", "Em Mais → Bancos. O saldo que você informar é o ponto de partida."],
    ["Como lanço uma entrada, uma saída ou uma transferência?", "Toque no botão + e escolha a opção. A bolinha do + pode ser arrastada para o outro lado da tela."],
    ["O saldo do app está diferente do banco. O que faço?", "Toque no +, escolha Ajuste de saldo, o banco, e digite quanto há nele agora. O app lança a diferença no extrato."],
  ]],
  ["Contratos", [
    ["Como faço um contrato?", "Toque no + e em Contrato. Preencha o nome, o tipo, o capital e o vencimento. O contrato sozinho não mexe no saldo do banco."],
    ["Qual a diferença entre os tipos?", "Capital e juros: parcelas com juros pela taxa.\nSó juros: cobra os juros todo mês até o capital voltar.\nSó capital: parcelas sem juros.\nCombinado juros: um valor fixo de juros por mês.\nCombinado capital: um valor fixo por mês que abate o capital."],
    ["O contrato já está em andamento. Como não aparecer pendência?", "Ligue a chave Está em dia: o que venceu antes de hoje conta como já pago e não entra no banco. Se só algumas foram pagas, deixe a chave desligada e preencha Recebidas antes, por exemplo 1-13, 15."],
    ["Para que serve o campo Emprestado em?", "Se a 1ª parcela vence mais de um mês depois do empréstimo, ela cobra os juros de todos esses meses. Conta pelo mês do calendário."],
    ["Posso mudar um contrato?", "Sim. Abra o contrato e toque em Alterar. O que já foi recebido não muda. Para começar um novo acordo com o que falta, toque em Renegociar."],
  ]],
  ["Recebimentos", [
    ["Como confirmo que recebi?", "Toque na parcela, informe o valor, a data e o banco que recebeu, e toque em Confirmar recebimento."],
    ["Recebi só uma parte da parcela.", "Informe o valor recebido. Ele entra primeiro nos juros, depois no capital, e o que faltar continua a receber."],
    ["Recebi menos e considero a parcela paga.", "Na hora de confirmar, ligue Quitar a parcela. O desconto sai primeiro dos juros e a diferença não é mais cobrada."],
    ["Confirmei errado. Como desfaço?", "Abra a parcela e toque em Desfazer o recebimento."],
    ["A parcela aparece como paga, mas não foi.", "Se está como Recebida antes, abra a parcela e toque em Informar como não paga."],
    ["A pessoa devolveu parte do capital fora da parcela.", "Abra o contrato e toque em Receber capital."],
  ]],
  ["Consultas", [
    ["Como vejo tudo de uma pessoa?", "Em Juros e capital, toque na lupa e digite o nome. Aparecem os contratos dela e a soma do que está em aberto e do que foi recebido."],
    ["Como somo alguns valores?", "Toque na calculadora, no topo, e depois nos valores que quer somar."],
    ["Como mando um contrato para a pessoa?", "Abra o contrato e toque em Compartilhar. O app monta um arquivo com as parcelas."],
    ["Como troco o mês?", "No Início ou no Extrato, toque no nome do mês, no topo. Falta receber e Recebidos, em Juros e capital, seguem o mês do Início."],
  ]],
  ["Segurança e atualização", [
    ["Onde ficam meus dados?", "Só neste celular. Se apagar o app ou trocar de aparelho sem backup, os dados se perdem."],
    ["Como faço o backup?", "Em Mais → Fazer backup. Na primeira vez o app pede para criar a senha. Envie a planilha para o seu e-mail ou guarde nos arquivos."],
    ["Como recupero um backup?", "Em Mais → Restaurar backup, escolha a planilha e digite a senha dela. Ela substitui os dados do celular."],
    ["Como troco a senha do backup?", "Em Mais → Senha do backup, digite a senha atual, a nova duas vezes e toque em Guardar. Vale para os próximos backups; os antigos continuam com a senha antiga. Faça um backup novo depois de trocar."],
    ["Esqueci a senha do backup.", "Em Mais → Senha do backup, toque em Esqueci a senha e complete o nome dos dois animais de estimação. O app deixa criar uma senha nova; faça um backup novo em seguida. As planilhas antigas só abrem com a senha antiga."],
    ["Como atualizo o app?", "Puxe a tela para baixo. Se houver versão nova, toque no aviso que aparece no Início. A versão fica em Mais."],
    ["Posso pôr um código para abrir?", "Sim, em Mais → Pedir código ao abrir. São 6 ou 8 números, e o app pede o nome de dois animais de estimação para o caso de esquecer. Esse código não é a senha do backup."],
    ["Como troco o código de abrir?", "Em Mais → Trocar código. O app pede o código atual e depois o novo."],
    ["Esqueci o código de abrir.", "Na tela do código, toque em Esqueci o código e complete o nome dos animais que você cadastrou. Se conferir, o app deixa criar um código novo."],
  ]],
];

let procurado = "";

export function ajuda() {
  app.tela.innerHTML = `${topo("Ajuda")}<main>
    <input type="search" class="busca-nome" id="duvida" placeholder="Qual é a dúvida?" aria-label="Procurar na ajuda" autocomplete="off" value="${app.seguro(procurado)}">
    ${PERGUNTAS.map(([assunto, lista]) => `<section class="quadro ajuda"><b>${assunto}</b>${lista.map(([p, resposta]) =>
      `<details><summary>${p}</summary><p>${resposta}</p></details>`).join("")}</section>`).join("")}
    <p class="leve" id="nada" hidden>Nada encontrado. Tente outra palavra.</p></main>`;
  const campo = app.tela.querySelector("#duvida");
  // todas as palavras digitadas precisam estar na pergunta ou na resposta
  const filtrar = () => {
    procurado = campo.value;
    const palavras = semAcento(procurado).split(/\s+/).filter(Boolean);
    let achou = false;
    app.tela.querySelectorAll(".ajuda").forEach(quadro => {
      let algum = false;
      quadro.querySelectorAll("details").forEach(d => {
        const serve = palavras.every(x => semAcento(d.textContent).includes(x));
        d.hidden = !serve;
        algum ||= serve;
      });
      quadro.hidden = !algum;
      achou ||= algum;
    });
    app.tela.querySelector("#nada").hidden = achou;
  };
  campo.addEventListener("input", filtrar);
  app.tela.querySelector("#voltar").addEventListener("click", app.voltar);
  filtrar();
}
