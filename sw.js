// Guarda o programa no aparelho para abrir sem internet. Não guarda nem envia dados.
// Ao publicar uma mudança, aumentar a versão aqui e em js/app.js.
const VERSAO = "financeiro-2.4";
const ARQUIVOS = ["./", "index.html", "estilo.css", "manifest.webmanifest", "js/ajuda.js", "js/anual.js", "js/app.js", "js/backup.js", "js/cadastros.js", "js/cadastros_telas.js", "js/cofre.js", "js/contratos.js", "js/contrato_pdf.js", "js/contratos_telas.js", "js/evolucao.js", "js/guardar.js", "js/operacoes.js", "js/planilha.js", "js/regras.js", "js/simulador.js", "js/telas.js", "icones/icone-180.png", "icones/icone-192.png", "icones/icone-512.png"];

self.addEventListener("install", e => e.waitUntil(
  caches.open(VERSAO).then(c => c.addAll(ARQUIVOS.map(a => new Request(a, { cache: "reload" }))))));

self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(nomes => Promise.all(nomes.filter(n => n.startsWith("financeiro-") && n !== VERSAO).map(n => caches.delete(n))))
    .then(() => self.clients.claim())));

// a versão nova só entra quando o dono toca em "atualizar"
self.addEventListener("message", e => { if (e.data === "atualizar") self.skipWaiting(); });

self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(VERSAO).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
