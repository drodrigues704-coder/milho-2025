// Parcelas semelhantes: com quem cada parcela é comparada.
// Mesma região, mesmo destino provável e área mais próxima. Uma parcela de 50 ha
// fica com as grandes e uma de 6 ha com as pequenas: a gestão (rega, máquinas,
// datas) muda com a dimensão. Sem imports, para se poder testar com node --test.

export const N_SEMELHANTES = 30;
const MIN_GRUPO = 5;          // abaixo disto um percentil não diz nada
const METRICAS = ['score', 'sos_doy', 'pico_doy', 'eos_doy', 'duracao', 'ndmi_medio_ciclo'];

// A própria parcela e as n de área mais próxima, medida pela razão das áreas
// (20 ha está tão perto de 10 ha como de 40 ha). Devolve null sem grupo útil.
export function grupoSemelhante(parcelas, culId, n = N_SEMELHANTES) {
  const alvo = parcelas[String(culId)];
  if (!alvo?.ok || !(alvo.area_ha > 0)) return null;
  const destino = alvo.destino?.provavel;
  const mesmoDestino = destino === 'silagem' || destino === 'grão';
  const dist = (p) => Math.abs(Math.log(p.area_ha / alvo.area_ha));
  const outras = Object.values(parcelas)
    .filter((p) => p !== alvo && p.ok && p.area_ha > 0 && (!mesmoDestino || p.destino?.provavel === destino))
    .sort((a, b) => dist(a) - dist(b) || a.cul_id - b.cul_id)
    .slice(0, n);
  const membros = [alvo, ...outras];
  if (membros.length < MIN_GRUPO) return null;
  const areas = membros.map((p) => p.area_ha);
  return {
    membros, n: outras.length, destino: mesmoDestino ? destino : null,
    areaMin: Math.min(...areas), areaMax: Math.max(...areas),
    ids: new Set(membros.map((p) => String(p.cul_id))),
  };
}

// Listas ordenadas das métricas do grupo, no formato de analise.distribuicao.
export function distribuicoesGrupo(grupo) {
  const out = {};
  for (const m of METRICAS) {
    out[m] = grupo.membros.map((p) => p.metricas?.[m]).filter((v) => v != null).sort((a, b) => a - b);
  }
  return out;
}

// Quantil com interpolação linear, como o numpy.
function quantil(ordenada, q) {
  const pos = (ordenada.length - 1) * q;
  const i = Math.floor(pos), f = pos - i;
  return i + 1 < ordenada.length ? ordenada[i] + f * (ordenada[i + 1] - ordenada[i]) : ordenada[i];
}

// Faixa P10–P90 e mediana do grupo, semana a semana (formato de analise.bandas).
export function bandaGrupo(grupo, indice, nSemanas) {
  const b = { p10: [], p50: [], p90: [], n: [] };
  for (let k = 0; k < nSemanas; k++) {
    const v = grupo.membros.map((p) => p.serie?.[indice]?.[k]).filter((x) => x != null).sort((a, c) => a - c);
    b.n.push(v.length);
    const ok = v.length >= MIN_GRUPO;
    b.p10.push(ok ? quantil(v, 0.1) : null);
    b.p50.push(ok ? quantil(v, 0.5) : null);
    b.p90.push(ok ? quantil(v, 0.9) : null);
  }
  return b;
}
