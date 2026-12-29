// Arranque e estado da app.
import { lerEstado, gravarEstado, obterJSON, INDICES, num, esc } from './util.js?v=31';
import { iniciarMapa, mostrarRegiao, selecionarParcela, voltarRegiao, mostrarPixeis, mostrarAnomalias, limparPixeis, invalidar } from './mapa.js?v=31';
import { grupoSemelhante } from './semelhantes.js?v=31';
import { vistaRegiao, vistaParcela, atualizarSemana, mostrarControloTempo, mostrarPranchas, ocultarPranchas, mostrarErro } from './painel.js?v=31';

const MAPA_IDX = new Set(Object.keys(INDICES));
const cache = { regiao: {}, pixeis: {} };
let meta = null;
// v: o que o mapa da parcela mostra — 'indice' (semana a semana) ou 'anomalias' (ciclo)
const estado = { r: null, p: null, i: 'NDRE', s: null, v: 'indice' };
// parcela aberta: semanas da região e grelha de píxeis (null se não houver)
const atual = { semanas: null, pix: null, grupo: null };

function mudarSemana(k) {
  if (!atual.semanas) return;
  k = Math.max(0, Math.min(atual.semanas.length - 1, k));
  estado.s = k;
  atualizarSemana(k, atual.semanas);
  if (atual.pix) desenharPixeis(atual.pix);
  gravarEstado(estado);
}

function mudarModo(modo) {
  estado.v = modo === 'anomalias' && atual.pix?.anomalias ? 'anomalias' : 'indice';
  if (atual.pix) desenharPixeis(atual.pix);
  gravarEstado(estado);
}

function ligarControloTempo() {
  const sl = document.getElementById('sl-semana');
  sl.addEventListener('input', () => mudarSemana(Number(sl.value)));
  document.getElementById('semana-ant').addEventListener('click', () => mudarSemana(estado.s - 1));
  document.getElementById('semana-seg').addEventListener('click', () => mudarSemana(estado.s + 1));
}

function fecharParcela() {
  atual.semanas = null; atual.pix = null; atual.grupo = null;
  mostrarControloTempo(false);
  ocultarPranchas();
}

const sel = document.getElementById('sel-regiao');
const avisoMapa = document.getElementById('estado-mapa');

function avisar(txt) {
  avisoMapa.hidden = !txt;
  avisoMapa.textContent = txt || '';
}

async function dadosRegiao(chave) {
  if (!cache.regiao[chave]) {
    avisar('A carregar a região…');
    const [geo, analise] = await Promise.all([
      obterJSON(`data/${chave}/parcelas.geojson`),
      obterJSON(`data/${chave}/analise.json`),
    ]);
    cache.regiao[chave] = { geo, analise };
    avisar(null);
  }
  return cache.regiao[chave];
}

async function dadosPixeis(culId) {
  if (!(culId in cache.pixeis)) {
    avisar('A carregar a grelha de píxeis…');
    cache.pixeis[culId] = await obterJSON(`data/pixeis/${culId}.json`);
    avisar(null);
  }
  return cache.pixeis[culId];
}

const regAtual = () => meta.regioes.find((r) => r.chave === estado.r);

async function abrirRegiao(chave, { manterParcela = false } = {}) {
  estado.r = chave;
  if (!manterParcela) { estado.p = null; estado.s = null; }
  fecharParcela();
  sel.value = chave;
  const reg = regAtual();
  const { geo, analise } = await dadosRegiao(chave);
  const comParcela = Boolean(estado.p && analise.parcelas[estado.p]);
  mostrarRegiao(geo, reg.bbox, { ajustar: !comParcela });
  if (comParcela) {
    await abrirParcela(estado.p, { zoom: true });
  } else {
    estado.p = null;
    vistaRegiao(reg, analise, { aoAbrirParcela: (id) => abrirParcela(id) });
    gravarEstado(estado);
  }
}

function semanaPorDefeito(p, semanas) {
  // Semana do pico (limiares) se houver; senão a última com dados.
  const alvo = p.fenologia?.limiares?.pico;
  if (alvo) {
    const k = semanas.indexOf(alvo);
    if (k >= 0) return k;
  }
  const s = p.serie.NDRE;
  for (let k = s.length - 1; k >= 0; k--) if (s[k] != null) return k;
  return 0;
}

async function abrirParcela(culId, { zoom = true } = {}) {
  const reg = regAtual();
  const { analise } = await dadosRegiao(estado.r);
  const p = analise.parcelas[culId];
  if (!p) return;
  estado.p = culId;
  let pix = null;
  if (p.detalhe) {
    try { pix = await dadosPixeis(culId); } catch (e) { avisar('Não foi possível carregar a grelha de píxeis.'); }
  } else {
    limparPixeis();
  }
  if (estado.s == null || estado.s >= analise.semanas.length) estado.s = semanaPorDefeito(p, analise.semanas);
  atual.semanas = analise.semanas; atual.pix = pix;
  atual.grupo = grupoSemelhante(analise.parcelas, culId);
  if (!pix?.anomalias) estado.v = 'indice';
  selecionarParcela(culId, { zoom, comPranchas: Boolean(pix && p.ok), ids: atual.grupo?.ids });
  render(p, reg, analise, pix);
  mostrarControloTempo(Boolean(pix), analise.semanas, estado.s);
  mostrarPranchas(p, pix, analise.semanas, estado.s, mudarSemana, analise.fim_dados);
  invalidar();
  if (pix) desenharPixeis(pix);
  gravarEstado(estado);
  for (const id of ['painel-esq', 'painel-dir']) document.getElementById(id).scrollTop = 0;
}

function desenharPixeis(pix) {
  if (estado.v === 'anomalias' && pix.anomalias) { mostrarAnomalias(pix, estado.s); return; }
  const idx = MAPA_IDX.has(estado.i) ? estado.i : 'NDRE';
  mostrarPixeis(pix, idx, estado.s);
}

function render(p, reg, analise, pix) {
  vistaParcela(p, reg, analise, pix, estado, {
    aoVoltar: () => {
      estado.p = null; estado.s = null;
      fecharParcela();
      voltarRegiao(reg.bbox);
      vistaRegiao(reg, analise, { aoAbrirParcela: (id) => abrirParcela(id) });
      gravarEstado(estado);
    },
    aoMudarIndice: (i) => {
      estado.i = i;
      render(p, reg, analise, pix);
      if (pix) { atualizarSemana(estado.s, analise.semanas); desenharPixeis(pix); }
      gravarEstado(estado);
    },
    aoMudarSemana: mudarSemana,
    aoMudarModo: mudarModo,
    grupo: atual.grupo,
  });
}

// ---------------- Pesquisa pelo nº da parcela ----------------
// Aceita o nº da parcela no iSIP (13 algarismos) ou o número que a app mostra.
let indicePesquisa = null;
const resPesquisa = document.getElementById('res-pesquisa');
const inPesquisa = document.getElementById('in-pesquisa');

function mostrarResultado(html) {
  resPesquisa.innerHTML = html;
  resPesquisa.hidden = !html;
}

async function irPara([chave, culId]) {
  mostrarResultado('');
  estado.s = null;
  if (chave === estado.r) { await abrirParcela(String(culId)); return; }
  estado.p = String(culId);
  await abrirRegiao(chave, { manterParcela: true });
}

async function procurar() {
  const q = inPesquisa.value.replace(/\D/g, '');
  if (!q) {
    mostrarResultado('<p>Escreva o número da parcela como aparece no iSIP, com 13 algarismos.</p>');
    return;
  }
  if (!indicePesquisa) indicePesquisa = await obterJSON('data/pesquisa.json');
  const zonas = indicePesquisa[q];
  if (!zonas) {
    mostrarResultado(`<p>A parcela ${esc(q)} não está na demo.</p>
      <p>A demo só tem parcelas de milho com 5 ha ou mais, de seis regiões.
      <a class="ligacao" href="metodologia.html">Ver os limites</a></p>`);
    return;
  }
  if (zonas.length === 1) { await irPara(zonas[0]); return; }
  const nome = (c) => meta.regioes.find((r) => r.chave === c)?.nome || c;
  mostrarResultado(`<p>A parcela ${esc(q)} tem ${zonas.length} zonas de milho, analisadas à parte. Escolha uma:</p>
    <ul>${zonas.map((z, k) => `<li><button type="button" data-k="${k}">${num(z[2], 1)} ha · zona ${z[1]} · ${esc(nome(z[0]))}</button></li>`).join('')}</ul>`);
  resPesquisa.querySelectorAll('button[data-k]').forEach((b) =>
    b.addEventListener('click', () => irPara(zonas[Number(b.dataset.k)]).catch(falhou)));
  resPesquisa.querySelector('button')?.focus();
}

function ligarPesquisa() {
  document.getElementById('pesquisa').addEventListener('submit', (e) => {
    e.preventDefault();
    procurar().catch((err) => mostrarResultado(`<p>Não foi possível procurar: ${esc(err.message)}</p>`));
  });
  inPesquisa.addEventListener('input', () => { if (!inPesquisa.value) mostrarResultado(''); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !resPesquisa.hidden) { mostrarResultado(''); inPesquisa.focus(); } });
  document.addEventListener('click', (e) => { if (!resPesquisa.hidden && !e.target.closest('#pesquisa')) mostrarResultado(''); });
}

async function arrancar() {
  try {
    meta = await obterJSON('data/regioes.json');
  } catch (e) {
    mostrarErro(`${e.message}. Confirme que a app está a ser servida por um servidor web (não abrir o ficheiro diretamente).`, arrancar);
    return;
  }
  sel.innerHTML = meta.regioes.map((r) => `<option value="${r.chave}">${r.nome}</option>`).join('');
  sel.addEventListener('change', () => abrirRegiao(sel.value).catch(falhou));
  ligarControloTempo();
  ligarPesquisa();

  const ini = lerEstado();
  if (ini.i && (INDICES[ini.i] || ini.i === 'AREA')) estado.i = ini.i;
  estado.r = meta.regioes.some((r) => r.chave === ini.r) ? ini.r : meta.regioes[0].chave;
  estado.p = ini.p;
  estado.v = ini.v;
  estado.s = Number.isFinite(ini.s) ? ini.s : null;
  iniciarMapa((id) => abrirParcela(id, { zoom: true }).catch(falhou));
  await abrirRegiao(estado.r, { manterParcela: true }).catch(falhou);
  window.addEventListener('resize', invalidar);
}

function falhou(e) {
  console.error(e);
  avisar(null);
  mostrarErro(e.message, () => abrirRegiao(estado.r).catch(falhou));
}

arrancar();
