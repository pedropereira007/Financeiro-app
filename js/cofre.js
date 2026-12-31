// Senha na planilha do backup, no mesmo formato do Excel (ECMA-376 "agile": AES-256 e SHA-512).
// O Excel pede a senha ao abrir. Tudo é feito no aparelho.

const VOLTAS = 100000, BLOCO = 4096, SETOR = 512, MINIMO = 4096;
const FIM = 0xFFFFFFFE, LIVRE = 0xFFFFFFFF, DO_FAT = 0xFFFFFFFD;
const ASSINATURA = [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1];
const CHAVES = {
  entrada: [0xfe, 0xa7, 0xd2, 0x76, 0x3b, 0x4b, 0x9e, 0x79], conferencia: [0xd7, 0xaa, 0x0f, 0x6d, 0x30, 0x61, 0x34, 0x4e],
  chave: [0x14, 0x6e, 0x0b, 0xe7, 0xab, 0xac, 0xd0, 0xd6], hmacChave: [0x5f, 0xb2, 0xad, 0x01, 0x0c, 0xb9, 0xe1, 0xf6],
  hmacValor: [0xa0, 0x67, 0x7f, 0x02, 0xb2, 0x2c, 0x84, 0x33],
};
const sub = () => crypto.subtle;
const sorteio = n => crypto.getRandomValues(new Uint8Array(n));
const juntar = (...partes) => {
  const saida = new Uint8Array(partes.reduce((s, p) => s + p.length, 0));
  partes.reduce((onde, p) => (saida.set(p, onde), onde + p.length), 0);
  return saida;
};
const le32 = n => new Uint8Array([n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255]);
const b64 = dados => btoa(String.fromCharCode(...dados));
const deB64 = texto => Uint8Array.from(atob(texto), c => c.charCodeAt(0));
const resumo = async (nome, ...partes) => new Uint8Array(await sub().digest(nome, juntar(...partes)));
/** IV ou chave com o tamanho pedido: corta, ou completa com 0x36, como manda o formato. */
const ajustar = (dados, n) => { const s = new Uint8Array(n).fill(0x36); s.set(dados.subarray(0, n)); return s; };

const chaveAes = bytes => sub().importKey("raw", bytes, "AES-CBC", false, ["encrypt", "decrypt"]);
/** AES-CBC sem preenchimento (o navegador só sabe com: o bloco a mais é cortado ou acrescentado). */
async function cifrar(chave, iv, dados) {
  const inteiro = ajustarZeros(dados, Math.ceil(dados.length / 16) * 16);
  return new Uint8Array(await sub().encrypt({ name: "AES-CBC", iv }, chave, inteiro)).slice(0, inteiro.length);
}
async function decifrar(chave, iv, dados) {
  const ultimo = dados.length ? dados.slice(-16) : iv;
  const fecho = new Uint8Array(await sub().encrypt({ name: "AES-CBC", iv: ultimo }, chave, new Uint8Array(0)));
  return new Uint8Array(await sub().decrypt({ name: "AES-CBC", iv }, chave, juntar(dados, fecho)));
}
function ajustarZeros(dados, n) {
  if (dados.length === n) return dados;
  const s = new Uint8Array(n);
  s.set(dados);
  return s;
}

/** A senha passada 100 mil vezes pelo SHA: é o que torna caro tentar adivinhar. */
async function moer(senha, sal, nome, voltas) {
  const utf16 = new Uint8Array(senha.length * 2);
  for (let i = 0; i < senha.length; i++) { utf16[i * 2] = senha.charCodeAt(i) & 255; utf16[i * 2 + 1] = senha.charCodeAt(i) >> 8; }
  let h = await resumo(nome, sal, utf16);
  const caixa = new Uint8Array(4 + h.length);
  for (let i = 0; i < voltas; i++) {
    caixa.set(le32(i)); caixa.set(h, 4);
    h = new Uint8Array(await sub().digest(nome, caixa));
  }
  return h;
}

// ---- o envelope: um "disco" pequeno com as partes do arquivo (formato composto da Microsoft)
function montarEnvelope(partes) {
  // a ordem dos nomes na árvore é pelo tamanho, depois alfabética: o do meio é a raiz
  const ordem = [...partes].sort((a, b) => a.nome.length - b.nome.length || a.nome.toUpperCase().localeCompare(b.nome.toUpperCase()));
  const usados = ordem.map(p => Math.ceil(p.dados.length / SETOR));
  const nPastas = Math.ceil((ordem.length + 1) / 4), resto = nPastas + usados.reduce((s, n) => s + n, 0);
  let nFat = 1;
  while (nFat * 128 < nFat + resto) nFat++;
  if (nFat > 109) throw new Error("Backup grande demais para proteger com senha.");
  const saida = new Uint8Array(SETOR * (1 + nFat + resto)), v = new DataView(saida.buffer);
  const u16 = (em, n) => v.setUint16(em, n, true), u32 = (em, n) => v.setUint32(em, n >>> 0, true);
  saida.set(ASSINATURA);
  u16(24, 0x3E); u16(26, 3); u16(28, 0xFFFE); u16(30, 9); u16(32, 6);
  u32(44, nFat); u32(48, nFat); u32(56, MINIMO); u32(60, FIM); u32(68, FIM);
  for (let i = 0; i < 109; i++) u32(76 + i * 4, i < nFat ? i : LIVRE);
  const fat = i => SETOR + i * 4, noSetor = i => SETOR * (i + 1);
  for (let i = 0; i < nFat * 128; i++) u32(fat(i), LIVRE);
  for (let i = 0; i < nFat; i++) u32(fat(i), DO_FAT);
  const encadear = (de, n) => { for (let i = 0; i < n; i++) u32(fat(de + i), i === n - 1 ? FIM : de + i + 1); };
  encadear(nFat, nPastas);
  let livre = nFat + nPastas;
  const inicios = ordem.map((p, i) => {
    const inicio = livre;
    saida.set(p.dados, noSetor(inicio));
    encadear(inicio, usados[i]);
    livre += usados[i];
    return inicio;
  });
  const entrada = (i, nome, tipo, { esquerda = LIVRE, direita = LIVRE, filho = LIVRE, inicio = 0, tamanho = 0 }) => {
    const em = noSetor(nFat) + i * 128;
    for (let k = 0; k < nome.length; k++) u16(em + k * 2, nome.charCodeAt(k));
    u16(em + 64, nome ? (nome.length + 1) * 2 : 0);
    saida[em + 66] = tipo; saida[em + 67] = 1;
    u32(em + 68, esquerda); u32(em + 72, direita); u32(em + 76, filho); u32(em + 116, inicio); u32(em + 120, tamanho);
  };
  const meio = ordem.length >> 1;
  entrada(0, "Root Entry", 5, { filho: meio + 1, inicio: FIM });
  ordem.forEach((p, i) => entrada(i + 1, p.nome, 2, {
    esquerda: i === meio && i > 0 ? i : LIVRE, direita: i === meio && i < ordem.length - 1 ? i + 2 : LIVRE,
    inicio: inicios[i], tamanho: p.dados.length }));
  for (let i = ordem.length + 1; i < nPastas * 4; i++) entrada(i, "", 0, {});
  return saida;
}

/** Devolve nome → bytes. Lê também o que o Excel grava (que usa setores pequenos). */
function abrirEnvelope(dados) {
  const v = new DataView(dados.buffer, dados.byteOffset, dados.byteLength), u32 = em => v.getUint32(em, true);
  const setor = 1 << v.getUint16(30, true), pequeno = 1 << v.getUint16(32, true), corte = u32(56);
  const pegar = i => dados.subarray((i + 1) * setor, (i + 2) * setor);
  const difat = Array.from({ length: 109 }, (_, i) => u32(76 + i * 4));
  for (let s = u32(68), n = 0; s < DO_FAT && n < 1000; n++) {
    const parte = new DataView(pegar(s).slice().buffer);
    for (let i = 0; i < setor / 4 - 1; i++) difat.push(parte.getUint32(i * 4, true));
    s = parte.getUint32(setor - 4, true);
  }
  const tabela = bytes => Array.from({ length: bytes.length / 4 }, (_, i) => new DataView(bytes.buffer, bytes.byteOffset).getUint32(i * 4, true));
  const fat = tabela(juntar(...difat.slice(0, u32(44)).map(pegar)));
  const corrente = (inicio, mapa, ler) => {
    const partes = [];
    for (let s = inicio; s < DO_FAT; s = mapa[s]) {
      if (partes.length > dados.length / 64) throw new Error("Arquivo danificado.");
      partes.push(ler(s));
    }
    return juntar(...partes);
  };
  const pastas = corrente(u32(48), fat, pegar), p = new DataView(pastas.buffer);
  const entradas = [];
  for (let em = 0; em + 128 <= pastas.length; em += 128) {
    const n = p.getUint16(em + 64, true) / 2 - 1;
    if (pastas[em + 66]) entradas.push({ tipo: pastas[em + 66], inicio: p.getUint32(em + 116, true), tamanho: p.getUint32(em + 120, true),
      nome: String.fromCharCode(...Array.from({ length: Math.max(0, n) }, (_, i) => p.getUint16(em + i * 2, true))) });
  }
  const raiz = entradas.find(e => e.tipo === 5);
  const miniDisco = raiz.inicio < DO_FAT ? corrente(raiz.inicio, fat, pegar) : new Uint8Array(0);
  const miniFat = u32(60) < DO_FAT ? tabela(corrente(u32(60), fat, pegar)) : [];
  return new Map(entradas.filter(e => e.tipo === 2).map(e => [e.nome, (e.tamanho < corte
    ? corrente(e.inicio, miniFat, s => miniDisco.subarray(s * pequeno, (s + 1) * pequeno))
    : corrente(e.inicio, fat, pegar)).slice(0, e.tamanho)]));
}

export const temSenha = dados => ASSINATURA.every((b, i) => new Uint8Array(dados, 0, 8)[i] === b);

export async function proteger(planilha, senha, voltas = VOLTAS) {
  const claro = new Uint8Array(planilha);
  const salSenha = sorteio(16), salDados = sorteio(16), chave = sorteio(32), entrada = sorteio(16), chaveHmac = sorteio(64);
  const moida = await moer(senha, salSenha, "SHA-512", voltas);
  const daSenha = async (bloco, valor) => cifrar(await chaveAes(ajustar(await resumo("SHA-512", moida, new Uint8Array(bloco)), 32)), salSenha, valor);
  const aes = await chaveAes(chave);
  const partes = [le32(claro.length), le32(0)];
  for (let i = 0; i * BLOCO < claro.length; i++) {
    const iv = ajustar(await resumo("SHA-512", salDados, le32(i)), 16);
    partes.push(await cifrar(aes, iv, claro.subarray(i * BLOCO, (i + 1) * BLOCO)));
  }
  let pacote = juntar(...partes);
  // a parte precisa de um tamanho mínimo, e a assinatura vale para ela inteira
  if (pacote.length < MINIMO) pacote = ajustarZeros(pacote, MINIMO);
  const assinar = await sub().importKey("raw", chaveHmac, { name: "HMAC", hash: "SHA-512" }, false, ["sign"]);
  const hmac = new Uint8Array(await sub().sign("HMAC", assinar, pacote));
  const doPacote = async (bloco, valor) => cifrar(aes, ajustar(await resumo("SHA-512", salDados, new Uint8Array(bloco)), 16), valor);
  const comuns = 'saltSize="16" blockSize="16" keyBits="256" hashSize="64" cipherAlgorithm="AES" cipherChaining="ChainingModeCBC" hashAlgorithm="SHA512"';
  let xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<encryption xmlns="http://schemas.microsoft.com/office/2006/encryption" xmlns:p="http://schemas.microsoft.com/office/2006/keyEncryptor/password"><keyData ${comuns} saltValue="${b64(salDados)}"/>`
    + `<dataIntegrity encryptedHmacKey="${b64(await doPacote(CHAVES.hmacChave, chaveHmac))}" encryptedHmacValue="${b64(await doPacote(CHAVES.hmacValor, hmac))}"/>`
    + `<keyEncryptors><keyEncryptor uri="http://schemas.microsoft.com/office/2006/keyEncryptor/password"><p:encryptedKey spinCount="${voltas}" ${comuns} saltValue="${b64(salSenha)}"`
    + ` encryptedVerifierHashInput="${b64(await daSenha(CHAVES.entrada, entrada))}" encryptedVerifierHashValue="${b64(await daSenha(CHAVES.conferencia, await resumo("SHA-512", entrada)))}"`
    + ` encryptedKeyValue="${b64(await daSenha(CHAVES.chave, chave))}"/></keyEncryptor></keyEncryptors></encryption>`;
  // espaços no fim levam a parte ao tamanho mínimo sem mudar o que ela diz
  xml = xml.padEnd(MINIMO - 8, " ");
  const info = juntar(new Uint8Array([4, 0, 4, 0, 0x40, 0, 0, 0]), new TextEncoder().encode(xml));
  return montarEnvelope([{ nome: "EncryptionInfo", dados: info }, { nome: "EncryptedPackage", dados: pacote }]);
}

export async function abrir(arquivo, senha) {
  const partes = abrirEnvelope(new Uint8Array(arquivo));
  const info = partes.get("EncryptionInfo"), pacote = partes.get("EncryptedPackage");
  if (!info || !pacote) throw new Error("Este arquivo não é uma planilha com senha.");
  const xml = new TextDecoder().decode(info.subarray(8));
  const trecho = marca => xml.match(new RegExp(`<(?:\\w+:)?${marca}\\b[^>]*>`))?.[0] || "";
  const de = (texto, nome) => texto.match(new RegExp(`\\b${nome}="([^"]*)"`))?.[1];
  const dados = trecho("keyData"), trava = trecho("encryptedKey");
  if (!dados || !trava) throw new Error("Este tipo de proteção o app não sabe abrir.");
  const nomeSha = t => de(t, "hashAlgorithm").replace("SHA", "SHA-");
  const salSenha = deB64(de(trava, "saltValue")), bits = +de(trava, "keyBits") / 8;
  const moida = await moer(senha, salSenha, nomeSha(trava), +de(trava, "spinCount"));
  const daSenha = async (bloco, campo) => decifrar(await chaveAes(ajustar(await resumo(nomeSha(trava), moida, new Uint8Array(bloco)), bits)), ajustar(salSenha, 16), deB64(de(trava, campo)));
  const entrada = (await daSenha(CHAVES.entrada, "encryptedVerifierHashInput")).subarray(0, +de(trava, "saltSize"));
  const esperado = (await daSenha(CHAVES.conferencia, "encryptedVerifierHashValue")).subarray(0, +de(trava, "hashSize"));
  const veio = await resumo(nomeSha(trava), entrada);
  if (veio.length !== esperado.length || veio.some((b, i) => b !== esperado[i])) throw new Error("Senha errada.");
  const aes = await chaveAes((await daSenha(CHAVES.chave, "encryptedKeyValue")).subarray(0, +de(dados, "keyBits") / 8));
  const tamanho = new DataView(pacote.buffer).getUint32(0, true), salDados = deB64(de(dados, "saltValue")), saida = [];
  for (let i = 0; i * BLOCO < tamanho; i++) {
    const iv = ajustar(await resumo(nomeSha(dados), salDados, le32(i)), 16);
    const n = Math.ceil(Math.min(BLOCO, tamanho - i * BLOCO) / 16) * 16;
    saida.push(await decifrar(aes, iv, pacote.subarray(8 + i * BLOCO, 8 + i * BLOCO + n)));
  }
  return juntar(...saida).slice(0, tamanho).buffer;
}
