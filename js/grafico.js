// Gráfico da série temporal: parcela vs. banda regional, marcos fenológicos e cursor de semana.
import { num, dataCurta, mesCurto } from './util.js?v=33';

const Chart = window.Chart;
Chart.defaults.font.family = '"Alegreya Sans", system-ui, sans-serif';
let grafico = null;

const doy = (iso) => {
  const d = new Date(iso + 'T00:00:00Z');
  return Math.round((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400000) + 1;
};
const isoDeDoy = (n) => new Date(Date.UTC(2025, 0, n)).toISOString().slice(0, 10);

// Trama diagonal para o intervalo do fim do ciclo: «não há imagens aqui».
// (A faixa regional P10–P90 é uma mancha lisa da mesma cor; a trama distingue as duas.)
function tramaIntervalo(ctx) {
  const c = document.createElement('canvas');
  c.width = 6; c.height = 6;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(107,79,42,.55)';
  g.lineWidth = 1;
  g.beginPath(); g.moveTo(-1, 7); g.lineTo(7, -1); g.stroke();
  return ctx.createPattern(c, 'repeat');
}

// Marcos do ciclo pelos limiares (I–IV) e, quando o fim caiu numa lacuna de imagens,
// o intervalo entre a última semana ainda verde e a semana em que o fim foi visto.
function marcosLimiares(lim) {
  return {
    lista: [
      { doy: lim.sos && doy(lim.sos), rotulo: 'I', cor: '#2f6b3a' },
      { doy: lim.pico && doy(lim.pico), rotulo: 'II', cor: '#a15c00' },
      { doy: lim.senescencia && doy(lim.senescencia), rotulo: 'III', cor: '#5d6658' },
      { doy: lim.eos && doy(lim.eos), rotulo: 'IV', cor: '#6b4f2a' },
    ],
    intervalo: lim.eos && lim.eos_desde ? [doy(lim.eos_desde), doy(lim.eos)] : null,
  };
}

const marcosPlugin = {
  id: 'marcos',
  afterDatasetsDraw(chart, _a, opts) {
    const { ctx, chartArea: area, scales: { x } } = chart;
    ctx.save();
    // fim do ciclo algures dentro de uma lacuna de imagens
    if (opts.intervalo) {
      const a = Math.max(area.left, x.getPixelForValue(opts.intervalo[0]));
      const b = Math.min(area.right, x.getPixelForValue(opts.intervalo[1]));
      if (b > a) {
        ctx.fillStyle = tramaIntervalo(ctx);
        ctx.fillRect(a, area.top, b - a, area.bottom - area.top);
      }
    }
    // cursor da semana
    if (opts.cursor != null) {
      const x0 = x.getPixelForValue(opts.cursor), x1 = x.getPixelForValue(opts.cursor + 7);
      ctx.fillStyle = 'rgba(217,71,43,.22)';
      ctx.fillRect(x0, area.top, Math.max(2, x1 - x0), area.bottom - area.top);
    }
    // rótulos I–IV (os mesmos das pranchas): marcos na mesma semana juntam-se num só
    // rótulo («III·IV»); os que ficam a menos de 18 px alternam entre duas linhas.
    let ultimoPx = -Infinity, linhaRot = 0;
    const comRotulo = [];
    (opts.lista || []).filter((m) => m.doy != null && !m.tracejado)
      .map((m) => ({ ...m, px: x.getPixelForValue(m.doy) })).sort((a, b) => a.px - b.px)
      .forEach((m) => {
        const ant = comRotulo[comRotulo.length - 1];
        if (ant && Math.abs(m.px - ant.px) < 3) ant.rotulo += `·${m.rotulo}`;
        else comRotulo.push(m);
      });
    for (const m of opts.lista || []) {
      if (m.doy == null) continue;
      const px = x.getPixelForValue(m.doy);
      if (px < area.left || px > area.right) continue;
      ctx.strokeStyle = m.cor;
      ctx.lineWidth = 1.25;
      ctx.setLineDash(m.tracejado ? [4, 3] : []);
      ctx.beginPath(); ctx.moveTo(px, area.top + (m.tracejado ? 14 : 0)); ctx.lineTo(px, area.bottom); ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.font = '700 12px "Alegreya Sans", system-ui';
    ctx.textAlign = 'center';
    for (const m of comRotulo) {
      if (m.px < area.left || m.px > area.right) continue;
      linhaRot = m.px - ultimoPx < 18 ? 1 - linhaRot : 0;
      ultimoPx = m.px;
      ctx.fillStyle = m.cor;
      ctx.fillText(m.rotulo, m.px, area.top - 4 - linhaRot * 12);
    }
    ctx.restore();
  },
};

export function desenharGrafico(canvas, { semanas, serie, banda, indice, fenologia, cursor, aoEscolherSemana,
  nomeBanda = 'Região P10–P90', nomeMediana = 'Mediana regional' }) {
  const xs = semanas.map(doy);
  const pts = (arr) => arr.map((y, k) => ({ x: xs[k], y }));
  const datasets = [
    { label: 'P10', data: pts(banda.p10), borderWidth: 0, pointRadius: 0, fill: false, spanGaps: true, borderColor: 'transparent' },
    { label: nomeBanda, data: pts(banda.p90), borderWidth: 0, pointRadius: 0, fill: '-1', backgroundColor: 'rgba(138,107,62,.26)', spanGaps: true, borderColor: 'transparent' },
    { label: nomeMediana, data: pts(banda.p50), borderColor: '#8a6b3e', borderWidth: 1.5, borderDash: [5, 4], pointRadius: 0, spanGaps: true },
    { label: 'Parcela', data: pts(serie), borderColor: '#1d2a1f', backgroundColor: '#1d2a1f', borderWidth: 2.25, pointRadius: 3, pointHoverRadius: 5, spanGaps: true },
  ];
  const curva = fenologia?.logistica?.curva;
  if (indice === 'NDRE' && curva) {
    datasets.push({ label: 'Dupla logística', data: curva.map(([d, y]) => ({ x: doy(d), y })), borderColor: '#2f6b3a', borderWidth: 1.5, pointRadius: 0, borderDash: [], tension: 0.3 });
  }
  const log = fenologia?.logistica || {};
  const { lista: marcos, intervalo } = marcosLimiares(fenologia?.limiares || {});
  const lista = [
    ...marcos,
    { doy: log.sos && doy(log.sos), cor: '#2f6b3a', tracejado: true },
    { doy: log.pico && doy(log.pico), cor: '#a15c00', tracejado: true },
    { doy: log.eos && doy(log.eos), cor: '#6b4f2a', tracejado: true },
  ];

  if (grafico) grafico.destroy();
  grafico = new Chart(canvas, {
    type: 'line',
    data: { datasets },
    plugins: [marcosPlugin],
    options: {
      animation: false, maintainAspectRatio: false, parsing: true, normalized: true,
      layout: { padding: { top: 28 } },
      interaction: { mode: 'nearest', axis: 'x', intersect: false },
      scales: {
        x: {
          type: 'linear', min: xs[0], max: xs[xs.length - 1] + 7,
          afterBuildTicks: (ax) => {
            // um tick no dia 1 de cada mês
            ax.ticks = [];
            for (let m = 0; m < 12; m++) {
              const d = doy(new Date(Date.UTC(2025, m, 1)).toISOString().slice(0, 10));
              if (d >= ax.min && d <= ax.max) ax.ticks.push({ value: d });
            }
          },
          ticks: { callback: (v) => mesCurto(isoDeDoy(Math.round(v))), color: '#4e5a48', font: { size: 11 } },
          grid: { color: '#ddd3b6' },
        },
        y: { ticks: { color: '#4e5a48', font: { size: 11 }, callback: (v) => num(v, 1) }, grid: { color: '#ddd3b6' } },
      },
      plugins: {
        legend: { display: false },
        marcos: { lista, intervalo, cursor: cursor == null ? null : xs[cursor] },
        tooltip: {
          filter: (it) => it.datasetIndex >= 2,
          callbacks: {
            title: (its) => (its.length ? `Semana de ${dataCurta(isoDeDoy(Math.round(its[0].parsed.x)))}` : ''),
            label: (it) => `${it.dataset.label}: ${num(it.parsed.y, 3)}`,
          },
        },
      },
      onClick: (_e, _el, chart) => {
        const pos = Chart.helpers.getRelativePosition(_e, chart);
        const v = chart.scales.x.getValueForPixel(pos.x);
        let k = xs.findIndex((x0) => v >= x0 && v < x0 + 7);
        if (k < 0) k = v < xs[0] ? 0 : xs.length - 1;
        aoEscolherSemana?.(k);
      },
    },
  });
  return grafico;
}

// % da parcela > 10% abaixo da mediana, semana a semana (com e sem sinal de água)
export function desenharAreaFraca(canvas, { semanas, serie, fenologia, cursor, aoEscolherSemana }) {
  const xs = semanas.map(doy);
  const barras = (arr) => arr.map((y, k) => ({ x: xs[k] + 3.5, y }));
  const { lista, intervalo } = marcosLimiares(fenologia?.limiares || {});
  if (grafico) grafico.destroy();
  grafico = new Chart(canvas, {
    type: 'bar',
    data: {
      datasets: [
        { label: 'Com sinal de falta de água', data: barras(serie.fraca_agua), backgroundColor: '#67000d', stack: 'a' },
        { label: 'Sem sinal de falta de água', data: barras(serie.fraca), backgroundColor: '#ef8a62', stack: 'a' },
      ],
    },
    plugins: [marcosPlugin],
    options: {
      animation: false, maintainAspectRatio: false,
      layout: { padding: { top: 28 } },
      datasets: { bar: { barPercentage: 0.95, categoryPercentage: 1 } },
      scales: {
        x: {
          type: 'linear', stacked: true, min: xs[0], max: xs[xs.length - 1] + 7,
          afterBuildTicks: (ax) => {
            ax.ticks = [];
            for (let m = 0; m < 12; m++) {
              const d = doy(new Date(Date.UTC(2025, m, 1)).toISOString().slice(0, 10));
              if (d >= ax.min && d <= ax.max) ax.ticks.push({ value: d });
            }
          },
          ticks: { callback: (v) => mesCurto(isoDeDoy(Math.round(v))), color: '#4e5a48', font: { size: 11 } },
          grid: { color: '#ddd3b6' },
        },
        y: { stacked: true, beginAtZero: true, ticks: { color: '#4e5a48', font: { size: 11 }, callback: (v) => `${v}%` }, grid: { color: '#ddd3b6' } },
      },
      plugins: {
        legend: { display: false },
        marcos: { lista, intervalo, cursor: cursor == null ? null : xs[cursor] },
        tooltip: {
          callbacks: {
            title: (its) => (its.length ? `Semana de ${dataCurta(isoDeDoy(Math.round(its[0].parsed.x - 3.5)))}` : ''),
            label: (it) => `${it.dataset.label}: ${num(it.parsed.y, 1)}% da parcela`,
          },
        },
      },
      onClick: (_e, _el, chart) => {
        const pos = Chart.helpers.getRelativePosition(_e, chart);
        const v = chart.scales.x.getValueForPixel(pos.x);
        let k = xs.findIndex((x0) => v >= x0 && v < x0 + 7);
        if (k < 0) k = v < xs[0] ? 0 : xs.length - 1;
        aoEscolherSemana?.(k);
      },
    },
  });
  return grafico;
}

export function moverCursor(k, semanas) {
  if (!grafico) return;
  grafico.options.plugins.marcos.cursor = doy(semanas[k]);
  grafico.update('none');
}
