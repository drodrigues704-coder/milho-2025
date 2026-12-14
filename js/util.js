// Formatação, escalas de cor e estado no URL.

const nf = (min, max = min) => new Intl.NumberFormat('pt-PT', { minimumFractionDigits: min, maximumFractionDigits: max });
const NF = { 0: nf(0), 1: nf(1), 2: nf(2), 3: nf(3) };
const DF_CURTA = new Intl.DateTimeFormat('pt-PT', { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
const DF_LONGA = new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const DF_MES = new Intl.DateTimeFormat('pt-PT', { month: 'short', timeZone: 'UTC' });
export const mesCurto = (iso) => DF_MES.format(new Date(iso + 'T00:00:00Z')).replace('.', '');

export const num = (v, casas = 2) => (v == null || Number.isNaN(v) ? '—' : NF[casas].format(v));
export const dataCurta = (iso) => (iso ? DF_CURTA.format(new Date(iso + 'T00:00:00Z')) : '—');
export const dataLonga = (iso) => (iso ? DF_LONGA.format(new Date(iso + 'T00:00:00Z')) : '—');
export const doyParaIso = (doy, ano = 2025) => new Date(Date.UTC(ano, 0, doy)).toISOString().slice(0, 10);

// Fim do ciclo (EOS) pelos limiares. Quando o fim só foi visto depois de uma lacuna
// de imagens (eos_desde), não é uma data: é o intervalo entre a última semana ainda
// verde e a semana em que o copado já não estava lá.
export function fimDoCiclo(lim, fimDados) {
  if (!lim?.eos) return { texto: `> ${dataCurta(fimDados)}`, curto: `> ${dataCurta(fimDados)}`, dica: `O copado ainda estava verde no último dia com dados (${dataCurta(fimDados)})` };
  if (!lim.eos_desde) return { texto: dataCurta(lim.eos), curto: dataCurta(lim.eos), dica: '' };
  return {
    texto: `${dataCurta(lim.eos_desde)}–${dataCurta(lim.eos)}`,
    curto: `≤ ${dataCurta(lim.eos)}`,
    dica: `Fim entre ${dataCurta(lim.eos_desde)} e ${dataCurta(lim.eos)}: não há imagens limpas entre as duas semanas`,
  };
}

// Duração do ciclo em dias: um intervalo quando o fim caiu numa lacuna de imagens.
export const duracaoCiclo = (m) => (m.duracao_min != null && m.duracao_min !== m.duracao ? `${m.duracao_min}–${m.duracao}` : `${m.duracao}`);

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Escalas ColorBrewer (sequenciais) e viridis para o score.
const YLGN = ['#f7fcb9', '#d9f0a3', '#addd8e', '#78c679', '#41ab5d', '#238443', '#005a32'];
const YLGNBU = ['#edf8b1', '#c7e9b4', '#7fcdbb', '#41b6c4', '#1d91c0', '#225ea8', '#0c2c84'];
export const VIRIDIS = ['#440154', '#443983', '#31688e', '#21918c', '#35b779', '#90d743', '#fde725'];

// Os três índices mostrados, cada um com uma função. Escalas fixadas pelos
// percentis 2–98 dos píxeis das parcelas de detalhe (2025), para o pico não
// ficar todo da mesma cor.
export const INDICES = {
  NDRE: { nome: 'NDRE', desc: 'vigor e clorofila (azoto)', min: 0.05, max: 0.85, cores: YLGN },
  EVI: { nome: 'EVI', desc: 'biomassa do copado', min: 0.05, max: 0.85, cores: YLGN },
  NDMI: { nome: 'NDMI', desc: 'água na planta', min: -0.2, max: 0.8, cores: YLGNBU },
};

export function corClasse(cores, min, max, v) {
  if (v == null) return null;
  const n = cores.length;
  const k = Math.max(0, Math.min(n - 1, Math.floor(((v - min) / (max - min)) * n)));
  return cores[k];
}

export const SCORE = { min: 0, max: 50, cores: VIRIDIS };

// Estado no URL: r (região), p (parcela), i (índice), s (semana)
export function lerEstado() {
  const q = new URLSearchParams(location.search);
  return { r: q.get('r'), p: q.get('p'), i: q.get('i'), s: q.get('s') == null ? null : Number(q.get('s')), v: q.get('v') === 'anomalias' ? 'anomalias' : 'indice' };
}
export function gravarEstado(e) {
  const q = new URLSearchParams();
  if (e.r) q.set('r', e.r);
  if (e.p) q.set('p', e.p);
  if (e.i && e.i !== 'NDRE') q.set('i', e.i);
  if (e.s != null && e.p) q.set('s', e.s);
  if (e.p && e.v === 'anomalias') q.set('v', 'anomalias');
  history.replaceState(null, '', `${location.pathname}${q.toString() ? '?' + q : ''}`);
}

export async function obterJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ao carregar ${url}`);
  return r.json();
}

// Percentil (0–100) de um valor numa lista ordenada.
export function percentil(ordenada, v) {
  if (!ordenada.length || v == null) return null;
  let abaixo = 0, iguais = 0;
  for (const x of ordenada) { if (x < v) abaixo++; else if (x === v) iguais++; }
  return Math.round(((abaixo + iguais / 2) / ordenada.length) * 100);
}
