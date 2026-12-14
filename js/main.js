// Arranque e estado da app.
import { lerEstado, gravarEstado, obterJSON, INDICES } from './util.js?v=29';
import { iniciarMapa, mostrarRegiao, selecionarParcela, voltarRegiao, mostrarPixeis, mostrarAnomalias, limparPixeis, invalidar } from './mapa.js?v=29';
import { vistaRegiao, vistaParcela, atualizarSemana, mostrarControloTempo, mostrarPranchas, ocultarPranchas, mostrarErro } from './painel.js?v=29';

const MAPA_IDX = new Set(Object.keys(INDICES));
const cache = { regiao: {}, pixeis: {} };
let meta = null;
// v: o que o mapa da parcela mostra — 'indice' (semana a semana) ou 'anomalias' (ciclo)
const estado = { r: null, p: null, i: 'NDRE', s: null, v: 'indice' };
// parcela aberta: semanas da região e grelha de píxeis (null se não houver)
const atual = { semanas: null, pix: null };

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
  atual.semanas = null; atual.pix = null;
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
  if (!pix?.anomalias) estado.v = 'indice';
  selecionarParcela(culId, { zoom, comPranchas: Boolean(pix && p.ok) });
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
  });
}

async function arrancar() {
  try {
    meta = await obterJSON('data/regioes.json');
  } catch (e) {
    mostrarErro(`${e.message}. Confirma que a app está a ser servida por um servidor web (não abrir o ficheiro diretamente).`, arrancar);
    return;
  }
  sel.innerHTML = meta.regioes.map((r) => `<option value="${r.chave}">${r.nome}</option>`).join('');
  sel.addEventListener('change', () => abrirRegiao(sel.value).catch(falhou));
  ligarControloTempo();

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
