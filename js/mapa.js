// Mapa: parcelas da região (coloridas pelo score) e grelha de píxeis de 20 m.
import { INDICES, SCORE, corClasse, num, dataCurta, esc } from './util.js?v=33';

const L = window.L;
let mapa, camadaParcelas, camadaPontos, camadaPixeis, legenda, aoClicar;
let ligadoZoom = false;
const renderer = L.canvas({ padding: 0.3 });
let selecionada = null;
let semelhantes = null;   // Set de cul_id das parcelas com que a aberta é comparada

export function iniciarMapa(onClick) {
  aoClicar = onClick;
  // maxBoundsViscosity 1: o mapa não se deixa arrastar para fora da região aberta.
  mapa = L.map('mapa', { zoomControl: true, preferCanvas: true, minZoom: 6, maxZoom: 18, maxBoundsViscosity: 1 }).setView([39.3, -8.2], 7);
  const satelite = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 18, attribution: 'Imagem: Esri, Maxar, Earthstar Geographics',
  });
  // Cinzento claro da Esri (sem chave de API; a CARTO passou a exigir chave).
  // Só há imagem até ao zoom 16; acima disso o Leaflet amplia o nível 16.
  const esriClaro = (servico) => L.tileLayer(`https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/${servico}/MapServer/tile/{z}/{y}/{x}`, {
    maxZoom: 18, maxNativeZoom: 16, attribution: 'Mapa: Esri, HERE, Garmin, &copy; OpenStreetMap',
  });
  const claro = L.layerGroup([esriClaro('World_Light_Gray_Base'), esriClaro('World_Light_Gray_Reference')]);
  satelite.addTo(mapa);
  L.control.layers({ 'Satélite': satelite, 'Mapa claro': claro }, null, { position: 'topright' }).addTo(mapa);
  mapa.on('baselayerchange', (e) => {
    fundoClaro = e.layer === claro;
    camadaParcelas?.setStyle(estiloParcela);
    camadaPontos?.eachLayer((m) => m.setStyle(estiloPonto(m.feature.properties)));
    if (!camadaPixeis) legendaScore();
  });
  L.control.scale({ imperial: false, position: 'bottomright' }).addTo(mapa);
  mapa.on('resize', ajustarZoomMinimo);
  mapa.attributionControl.addAttribution('Parcelas: IFAP 2025 · Índices: Copernicus Sentinel-2');
  legenda = L.control({ position: 'bottomleft' });
  legenda.onAdd = () => L.DomUtil.create('div', 'legenda-mapa');
  legenda.addTo(mapa);
  return mapa;
}

// Contornos com contraste para o mapa de fundo: claros sobre o satélite, escuros sobre o mapa claro.
let fundoClaro = false;
// As parcelas com mapa de píxeis destacam-se das outras: contorno grosso e claro
// sobre o satélite (escuro sobre o mapa claro); as outras ficam com um filete fino.
function corContorno(detalhe) {
  if (fundoClaro) return detalhe ? '#0b1f14' : '#8f978f';
  return detalhe ? '#ffffff' : 'rgba(15,42,27,.8)';
}

function estiloParcela(f) {
  const p = f.properties;
  const sel = selecionada === String(p.cul_id);
  const sem = !sel && Boolean(semelhantes?.has(String(p.cul_id)));
  return {
    renderer,
    color: sel ? '#d9472b' : corContorno(p.detalhe || sem),
    weight: sel ? 3.5 : p.detalhe ? 3 : sem ? 2.25 : 1,
    dashArray: sem ? '6 4' : null,
    opacity: 1,
    fillColor: p.ok ? corClasse(SCORE.cores, SCORE.min, SCORE.max, p.score) : '#9aa19c',
    // Com uma parcela aberta, as vizinhas recuam no preenchimento, mas o contorno fica nítido.
    fillOpacity: sel ? (camadaPixeis ? 0 : 0.75) : sem ? 0.5 : selecionada ? 0.15 : 0.7,
  };
}

const ZOOM_PONTOS = 12;  // abaixo deste zoom, cada parcela também aparece como ponto

function textoParcela(p) {
  return `Parcela ${p.cul_id} · ${num(p.area_ha, 1)} ha<br>` +
    (p.ok ? `Score ${num(p.score, 1)} / 50` : 'Sem análise (dados insuficientes)') +
    (p.detalhe ? '<br>Com mapa de píxeis' : '');
}

function estiloPonto(p) {
  const sel = selecionada === String(p.cul_id);
  const sem = !sel && Boolean(semelhantes?.has(String(p.cul_id)));
  return {
    renderer, radius: sel ? 8 : p.detalhe || sem ? 6.5 : 4.5,
    color: sel ? '#d9472b' : p.detalhe || sem ? corContorno(true) : '#1b211d', weight: sel ? 3 : p.detalhe || sem ? 2.5 : 1,
    dashArray: sem ? '3 2.5' : null,
    fillColor: p.ok ? corClasse(SCORE.cores, SCORE.min, SCORE.max, p.score) : '#9aa19c', fillOpacity: 0.95,
  };
}

function atualizarPontos() {
  if (!camadaPontos) return;
  if (mapa.getZoom() < ZOOM_PONTOS) camadaPontos.addTo(mapa); else camadaPontos.remove();
}

// ---------- mapa preso à região ----------
// O mapa só mostra a região aberta, com uma margem: não se arrasta nem se afasta para fora dela.
let limitesRegiao = null, caixaRegiao = null;
function soltarRegiao() {
  limitesRegiao = null; caixaRegiao = null;
  mapa.setMaxBounds(null);
  mapa.setMinZoom(6);
}
function prenderRegiao(bbox) {
  caixaRegiao = L.latLngBounds([[bbox[0], bbox[1]], [bbox[2], bbox[3]]]);
  limitesRegiao = caixaRegiao.pad(0.15);
  ajustarZoomMinimo();
  mapa.setMaxBounds(limitesRegiao);
}
// O zoom mínimo é o que mostra a região inteira; muda quando a janela muda de tamanho.
function ajustarZoomMinimo() {
  if (caixaRegiao) mapa.setMinZoom(Math.max(6, mapa.getBoundsZoom(caixaRegiao, false, L.point(40, 40))));
}

export function mostrarRegiao(geojson, bbox) {
  soltarRegiao();
  if (camadaParcelas) camadaParcelas.remove();
  if (camadaPontos) camadaPontos.remove();
  limparPixeis();
  selecionada = null;
  semelhantes = null;
  camadaParcelas = L.geoJSON(geojson, {
    style: estiloParcela,
    onEachFeature: (f, layer) => {
      const p = f.properties;
      layer.bindTooltip(textoParcela(p), { sticky: true });
      layer.on('click', () => aoClicar(String(p.cul_id)));
    },
  }).addTo(mapa);
  camadaPontos = L.layerGroup();
  camadaParcelas.eachLayer((l) => {
    const p = l.feature.properties;
    const m = L.circleMarker(l.getBounds().getCenter(), estiloPonto(p));
    m.feature = l.feature;
    m.bindTooltip(textoParcela(p));
    m.on('click', () => aoClicar(String(p.cul_id)));
    camadaPontos.addLayer(m);
  });
  if (!ligadoZoom) { mapa.on('zoomend', atualizarPontos); ligadoZoom = true; }
  // Enquadra sempre a região antes de a prender, sem animação. Se o mapa estivesse fora dela,
  // o Leaflet animava a entrada e essa animação desfazia o salto seguinte para uma parcela.
  mapa.fitBounds([[bbox[0], bbox[1]], [bbox[2], bbox[3]]], { padding: [20, 20], animate: false });
  prenderRegiao(bbox);
  atualizarPontos();
  legendaScore();
}

// Margens do enquadramento da parcela: deixa livres a legenda (em baixo à esquerda),
// a barra de semanas (em cima) e a faixa das pranchas do ciclo (em baixo).
function margensParcela(comPranchas) {
  const largura = mapa.getSize().x;
  const css = getComputedStyle(document.documentElement);
  const faixa = comPranchas ? parseFloat(css.getPropertyValue('--pranchas-altura')) || 0 : 0;
  if (largura < 600) {
    // no telemóvel a legenda ocupa a largura útil: a parcela fica acima dela
    const alturaLeg = legenda.getContainer().getBoundingClientRect().height || 70;
    return { paddingTopLeft: [20, 64], paddingBottomRight: [20, faixa + alturaLeg + 50] };
  }
  const leg = legenda.getContainer().getBoundingClientRect().width || 260;
  return { paddingTopLeft: [leg + 24, 72], paddingBottomRight: [60, faixa + 24] };
}

// ids: as parcelas semelhantes à aberta (contorno tracejado), ou null.
export function selecionarParcela(culId, { zoom = true, comPranchas = false, ids = null } = {}) {
  selecionada = culId;
  semelhantes = culId ? ids : null;
  if (!camadaParcelas) return;
  legendaScore();
  camadaParcelas.setStyle(estiloParcela);
  camadaPontos?.eachLayer((m) => {
    m.setStyle(estiloPonto(m.feature.properties));
    m.setRadius(estiloPonto(m.feature.properties).radius);
    if (String(m.feature.properties.cul_id) === culId) m.bringToFront();
  });
  if (!culId) return;
  camadaParcelas.eachLayer((l) => {
    if (String(l.feature.properties.cul_id) === culId) {
      l.bringToFront();
      if (zoom) mapa.fitBounds(l.getBounds(), { ...margensParcela(comPranchas), maxZoom: 16, animate: false });
    }
  });
}

export function voltarRegiao(bbox) {
  limparPixeis();
  selecionarParcela(null);
  mapa.fitBounds([[bbox[0], bbox[1]], [bbox[2], bbox[3]]], { padding: [20, 20], animate: false });
  legendaScore();
}

// ---------- grelha de píxeis ----------
export function limparPixeis() {
  if (camadaPixeis) { camadaPixeis.remove(); camadaPixeis = null; }
}

export function mostrarPixeis(pix, indice, semana) {
  limparPixeis();
  const cfg = INDICES[indice];
  const vals = pix.valores[indice]?.[semana];
  if (!vals) return;
  const { lin, col, cantos, classe, fator } = pix;
  const W = col + 1;
  camadaPixeis = L.layerGroup();
  for (let i = 0; i < lin; i++) {
    for (let j = 0; j < col; j++) {
      const k = i * col + j;
      const c = classe[k];
      if (c === 0) continue;
      const v = vals[k] == null ? null : vals[k] / fator;
      const a = cantos[i * W + j], b = cantos[i * W + j + 1], d = cantos[(i + 1) * W + j + 1], e = cantos[(i + 1) * W + j];
      const cor = v == null ? '#9aa19c' : corClasse(cfg.cores, cfg.min, cfg.max, v);
      const pol = L.polygon([a, b, d, e], {
        renderer, color: c === 2 ? 'rgba(0,0,0,.25)' : 'rgba(0,0,0,.6)', weight: c === 2 ? 0.5 : 1,
        dashArray: c === 1 ? '2 2' : null,
        fillColor: cor, fillOpacity: c === 2 ? 0.92 : 0.4,
      });
      pol.bindTooltip(
        `${cfg.nome} ${v == null ? 'sem observação limpa' : num(v, 3)}<br>` +
        `${c === 2 ? 'Píxel interior' : 'Píxel de borda (mistura com o que está à volta)'}<br>` +
        `Semana de ${dataCurta(pix.semanas[semana])}`, { sticky: true });
      camadaPixeis.addLayer(pol);
    }
  }
  camadaPixeis.addTo(mapa);
  if (camadaParcelas) camadaParcelas.setStyle(estiloParcela);
  legendaIndice(indice, pix.semanas[semana]);
}

// ---------- anomalia da semana (dentro da parcela) ----------
// Divergente (ColorBrewer RdBu): vermelho = abaixo da mediana da parcela, azul = acima.
// (passos −10…−20% e +10…+20% mais saturados do que o RdBu de origem, para se distinguirem do neutro)
const ANOM_CORES = ['#b2182b', '#d6604d', '#f4a582', '#f7f7f7', '#92c5de', '#4393c3', '#2166ac'];
const ANOM_CORTES = [-30, -20, -10, 10, 20, 30];   // % face à mediana
function corAnom(v) {
  let i = 0;
  while (i < ANOM_CORTES.length && v >= ANOM_CORTES[i]) i++;
  return ANOM_CORES[i];
}
const ESTADO_TXT = { 'fora do ciclo': 'fora do ciclo ativo (antes do SOS ou depois do EOS)', 'poucas observações limpas': 'menos de 60% da parcela com observação limpa' };

export function mostrarAnomalias(pix, semana) {
  limparPixeis();
  const an = pix.anomalias;
  if (!an) return;
  const sw = an.semanal;
  const vals = sw.anom_pct[semana];
  const agua = sw.agua[semana];
  const { lin, col, cantos, classe } = pix;
  const W = col + 1;
  camadaPixeis = L.layerGroup();
  for (let i = 0; i < lin; i++) {
    for (let j = 0; j < col; j++) {
      const k = i * col + j;
      const geo = classe[k];
      if (geo === 0) continue;
      const a = cantos[i * W + j], b = cantos[i * W + j + 1], d = cantos[(i + 1) * W + j + 1], e = cantos[(i + 1) * W + j];
      const v = vals ? vals[k] : null;
      if (geo === 1 || v == null) {
        // borda, sem dados ou semana sem leitura: só o contorno
        camadaPixeis.addLayer(L.polygon([a, b, d, e], { renderer, color: 'rgba(0,0,0,.45)', weight: 0.75, dashArray: '2 2', fill: false, interactive: false }));
        continue;
      }
      const temAgua = agua && agua[k] === 1;
      const pol = L.polygon([a, b, d, e], {
        renderer, color: temAgua ? '#000' : 'rgba(0,0,0,.25)', weight: temAgua ? 1.75 : 0.5,
        fillColor: corAnom(v), fillOpacity: 0.9,
      });
      const pers = an.persist_pct[k];
      const atraso = an.atraso_dias[k] != null && Math.abs(an.atraso_dias[k]) >= 7
        ? `<br>Arranque ${an.atraso_dias[k] > 0 ? '+' : ''}${num(an.atraso_dias[k], 0)} dias face à parcela` : '';
      pol.bindTooltip(
        `<strong>NDRE ${v > 0 ? '+' : ''}${num(v, 0)}% face à parcela</strong> · semana de ${dataCurta(pix.semanas[semana])}` +
        (temAgua ? '<br>Com sinal de falta de água (NDMI abaixo do esperado para o vigor)' : v < -10 ? '<br>Sem sinal de falta de água' : '') +
        (pers != null ? `<br>No planalto, abaixo de −10% em ${num(pers, 0)}% das semanas` : '') + atraso,
        { sticky: true });
      camadaPixeis.addLayer(pol);
    }
  }
  camadaPixeis.addTo(mapa);
  if (camadaParcelas) camadaParcelas.setStyle(estiloParcela);
  const el = legenda.getContainer();
  const est = sw.estado[semana];
  el.innerHTML = `<strong>Anomalia do NDRE face à parcela</strong>${escalaHTML(ANOM_CORES)}
    <div class="marcas"><span>≤ −30%</span><span>±10%</span><span>≥ +30%</span></div>
    <div class="px"><span><i class="agua"></i>Com sinal de falta de água</span></div>
    <div class="fonte">${est === 'ok'
      ? `Semana de ${dataCurta(pix.semanas[semana])} · cada píxel face à mediana da parcela nessa semana · píxeis de borda só com contorno`
      : `Sem leitura na semana de ${dataCurta(pix.semanas[semana])}: ${ESTADO_TXT[est] || est}.`}</div>`;
}

// ---------- legendas ----------
function escalaHTML(cores) {
  return `<div class="escala">${cores.map((c) => `<span style="background:${c}"></span>`).join('')}</div>`;
}

// Amostra de uma parcela como aparece no mapa: preenchimento e contorno sobre o fundo atual.
function amostra({ cor, peso, tracejado = false, preench = corClasse(SCORE.cores, SCORE.min, SCORE.max, 32) }) {
  const fundo = fundoClaro ? '#e2e2de' : '#3d4b36';
  return `<svg class="amostra" width="28" height="16" viewBox="0 0 28 16" aria-hidden="true">
    <rect width="28" height="16" fill="${fundo}"/>
    <rect x="5" y="3.5" width="18" height="9" fill="${preench}" fill-opacity=".75" stroke="${cor}" stroke-width="${peso}"${tracejado ? ' stroke-dasharray="4 2.5"' : ''}/></svg>`;
}

function legendaScore() {
  const el = legenda.getContainer();
  const linhas = [];
  if (selecionada) {
    linhas.push([amostra({ cor: '#d9472b', peso: 3 }), 'Parcela aberta']);
    if (semelhantes) linhas.push([amostra({ cor: corContorno(true), peso: 2, tracejado: true }), 'Semelhantes, com que é comparada']);
  }
  // Com uma parcela aberta, no telemóvel só ficam as duas primeiras linhas: o mapa é baixo.
  const geral = selecionada ? ' class="geral"' : '';
  linhas.push([amostra({ cor: corContorno(true), peso: 3 }), 'Com mapa de píxeis semana a semana', geral]);
  linhas.push([amostra({ cor: corContorno(false), peso: 1 }), 'Só com a média da parcela', geral]);
  linhas.push([amostra({ cor: corContorno(false), peso: 1, preench: '#9aa19c' }), 'Sem análise (dados insuficientes)', geral]);
  el.innerHTML = `<strong>Score fenológico (0–50)</strong>${escalaHTML(SCORE.cores)}
    <div class="marcas"><span>0</span><span>25</span><span>50</span></div>
    <div class="fonte">Área sob a curva NDRE, ${esc('SOS → EOS')}</div>
    <ul class="contornos">${linhas.map(([a, t, c = '']) => `<li${c}>${a}<span>${t}</span></li>`).join('')}</ul>`;
}

function legendaIndice(indice, semanaIso) {
  const cfg = INDICES[indice];
  const el = legenda.getContainer();
  el.innerHTML = `<strong>${cfg.nome} · ${cfg.desc}</strong>${escalaHTML(cfg.cores)}
    <div class="marcas"><span>≤ ${num(cfg.min, 2)}</span><span>${num((cfg.min + cfg.max) / 2, 2)}</span><span>≥ ${num(cfg.max, 2)}</span></div>
    <div class="px"><span><i></i>Píxel interior</span><span><i class="borda"></i>Píxel de borda</span></div>
    <div class="fonte">Semana de ${dataCurta(semanaIso)} · mediana Sentinel-2 L2A, grelha de 20 m · adimensional</div>`;
}

export function invalidar() { mapa?.invalidateSize(); }
