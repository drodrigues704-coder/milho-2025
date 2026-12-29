// Painéis laterais: esquerdo (identificação + gráfico) e direito (análise).
import { num, dataCurta, doyParaIso, esc, percentil, fimDoCiclo, duracaoCiclo, INDICES, SCORE, corClasse } from './util.js?v=33';
import { desenharGrafico, desenharAreaFraca, moverCursor } from './grafico.js?v=33';
import { distribuicoesGrupo, bandaGrupo } from './semelhantes.js?v=33';

const esq = () => document.getElementById('painel-esq');
const dir = () => document.getElementById('painel-dir');
const Chart = window.Chart;
let histograma = null;

const ICONE_AVISO = '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5 15 14H1z" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 6v4M8 11.5v1" stroke="currentColor" stroke-width="1.5"/></svg>';

function pct(v, n) { return n ? Math.round((v / n) * 100) : 0; }

const DESTINO = { silagem: 'Silagem', 'grão': 'Grão', indeterminado: 'Indet.' };
const DESTINO_LONGO = { silagem: 'Silagem', 'grão': 'Grão', indeterminado: 'Indeterminado' };
export const DESTINO_COR = { silagem: '#2b8cbe', 'grão': '#d8a31a', indeterminado: '#9aa19c' };

// Destino provável na região + concordância com o declarado ao IFAP em 2024.
function blocoDestinos(reg) {
  const d = reg.destinos || {};
  const tot = (d.silagem || 0) + (d['grão'] || 0) + (d.indeterminado || 0);
  const v = reg.validacao_2024 || {};
  const M = v.matriz || {};
  const silOk = M['silagem|silagem'] || 0, silTot = silOk + (M['silagem|grão'] || 0);
  const grOk = M['grão|grão'] || 0, grTot = grOk + (M['grão|silagem'] || 0);
  const barra = ['silagem', 'grão', 'indeterminado'].map((k) =>
    `<span style="flex:${d[k] || 0};background:${DESTINO_COR[k]}" title="${DESTINO_LONGO[k]}: ${d[k] || 0}"></span>`).join('');
  return `<div class="bloco">
      <h3>Destino provável <span class="h-nota">pela forma como o ciclo termina</span></h3>
      <div class="barra-destino" role="img" aria-label="Silagem ${d.silagem || 0}, grão ${d['grão'] || 0}, indeterminado ${d.indeterminado || 0}">${barra}</div>
      <dl class="destinos">
        ${['silagem', 'grão', 'indeterminado'].map((k) => `<div><dt><i style="background:${DESTINO_COR[k]}"></i>${DESTINO_LONGO[k]}</dt><dd>${d[k] || 0}<small> · ${pct(d[k] || 0, tot)}%</small></dd></div>`).join('')}
      </dl>
      <p class="nota-mapa" title="Comparação com a finalidade declarada ao IFAP em 2024, nas ${v.n || 0} parcelas que tinham milho nesse ano">Confere com o IFAP 2024: silagem ${silOk}/${silTot}, grão ${grOk}/${grTot}.</p>
    </div>`;
}

// ---------------- Região ----------------
export function vistaRegiao(reg, analise, { aoAbrirParcela }) {
  const m = reg.mediana;
  const fr = reg.fragilidades || {};
  const n = reg.n_analisadas;
  const detalhe = reg.detalhe.map((id) => analise.parcelas[String(id)]).filter(Boolean)
    .sort((a, b) => (b.metricas?.score ?? -1) - (a.metricas?.score ?? -1));

  esq().innerHTML = `
    <div class="bloco">
      <h2>${esc(reg.nome)}</h2>
      <p class="sub">${reg.n_parcelas} parcelas de milho com 5 ha ou mais · IFAP 2025</p>
      <p class="como-usar">Clique numa parcela do mapa para ver a sua análise. Também a pode procurar pelo número do iSIP, lá em cima.</p>
      <dl class="factos">
        <div><dt>Com análise</dt><dd>${reg.n_analisadas}<small> / ${reg.n_parcelas}</small></dd></div>
        <div><dt>Score mediano</dt><dd>${num(m.score, 1)}<small> / 50</small></dd></div>
        <div><dt>Duração mediana</dt><dd>${num(m.duracao, 0)}<small> dias</small></dd></div>
        <div><dt>Início (SOS)</dt><dd>${dataCurta(doyParaIso(Math.round(m.sos_doy)))}</dd></div>
        <div><dt>Pico</dt><dd>${dataCurta(doyParaIso(Math.round(m.pico_doy)))}</dd></div>
        <div><dt>Fim (EOS)</dt><dd>${m.eos_doy == null ? '—' : dataCurta(doyParaIso(Math.round(m.eos_doy)))}</dd></div>
      </dl>
      <p class="nota-mapa">Datas e valores são medianas das parcelas da região.</p>
    </div>
    <div class="bloco prancha">
      <h3>Distribuição do score</h3>
      <p class="texto">Cada parcela só é comparada com as outras desta região: solo e clima mudam demasiado
        entre regiões para comparar, por exemplo, o Cávado com o Baixo Alentejo.</p>
      <div class="histograma"><canvas id="hist" aria-label="Histograma do score fenológico das parcelas da região" role="img"></canvas></div>
    </div>
    <div class="bloco prancha">
      <h3>Onde o método falha nesta região</h3>
      <table class="compacta">
        <tbody>
          <tr title="Sem imagens limpas nas semanas antes do fim: a data do fim é um intervalo, não um dia"><td>Fim dentro de uma lacuna de imagens</td><td class="dir">${fr.eos_intervalo ?? '—'}</td><td class="dir ext">${pct(fr.eos_intervalo, n)}%</td></tr>
          <tr><td>Ainda verde a ${dataCurta(analise.fim_dados)} (sem EOS)</td><td class="dir">${fr.sem_eos ?? '—'}</td><td class="dir ext">${pct(fr.sem_eos, n)}%</td></tr>
          <tr><td>Ciclo curto sem corte em verde</td><td class="dir">${fr.ciclo_curto ?? '—'}</td><td class="dir ext">${pct(fr.ciclo_curto, n)}%</td></tr>
          <tr><td>Métodos divergem mais de 7 dias</td><td class="dir">${fr.metodos_divergem_7d ?? '—'}</td><td class="dir ext">${pct(fr.metodos_divergem_7d, n)}%</td></tr>
          <tr><td>Diferença mediana no EOS</td><td class="dir">${fr.dif_mediana_eos ?? '—'} d</td><td></td></tr>
        </tbody>
      </table>
      <p class="nota-mapa"><a class="ligacao" href="metodologia.html">Porquê, e o que mudar</a></p>
    </div>`;

  dir().innerHTML = `
    ${blocoDestinos(reg)}
    <div class="bloco">
      <h3>Parcelas com mapa de píxeis</h3>
      <p class="texto">Com a grelha de 20 m semana a semana (contorno grosso no mapa).</p>
      <table class="lista-parcelas compacta">
        <thead><tr><th>Parcela</th><th class="dir">Score</th><th class="dir">SOS</th><th class="dir">EOS</th><th class="destino">Destino</th></tr></thead>
        <tbody>${detalhe.map((p) => `
          <tr data-id="${p.cul_id}" title="${num(p.area_ha, 1)} ha">
            <td><button class="linha" type="button" data-id="${p.cul_id}">${p.cul_id}</button>${p.notebook ? '<span class="etiqueta">notebook</span>' : ''}</td>
            <td class="dir">${p.ok ? num(p.metricas.score, 1) : '—'}</td>
            <td class="dir">${p.ok ? dataCurta(p.fenologia.limiares.sos) : '—'}</td>
            <td class="dir"${p.ok && fimDoCiclo(p.fenologia.limiares, analise.fim_dados).dica ? ` title="${esc(fimDoCiclo(p.fenologia.limiares, analise.fim_dados).dica)}"` : ''}>${p.ok ? fimDoCiclo(p.fenologia.limiares, analise.fim_dados).curto : '—'}</td>
            <td class="destino">${p.ok ? `<i class="ponto" style="background:${DESTINO_COR[p.destino.provavel]}"></i>${DESTINO[p.destino.provavel]}` : '—'}</td>
          </tr>`).join('')}</tbody>
      </table>
    </div>`;

  dir().querySelectorAll('tr[data-id]').forEach((tr) => tr.addEventListener('click', () => aoAbrirParcela(tr.dataset.id)));

  const scores = analise.distribuicao.score;
  const bins = Array.from({ length: 10 }, (_, k) => k * 5);
  const cont = bins.map((b) => scores.filter((s) => s >= b && (b === 45 ? s <= 50 : s < b + 5)).length);
  if (histograma) histograma.destroy();
  histograma = new Chart(document.getElementById('hist'), {
    type: 'bar',
    data: { labels: bins.map((b) => `${b}–${b + 5}`), datasets: [{ data: cont, backgroundColor: bins.map((b) => corClasse(SCORE.cores, 0, 50, b + 2.5)), borderWidth: 0 }] },
    options: {
      animation: false, maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: { callbacks: { title: (i) => `Score ${i[0].label}`, label: (i) => `${i.parsed.y} parcelas` } } },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#4e5a48', font: { size: 10 }, maxRotation: 0, autoSkip: true } },
        y: { ticks: { color: '#4e5a48', font: { size: 10 }, precision: 0 }, grid: { color: '#ddd3b6' } },
      },
    },
  });
}

// ---------------- Parcela ----------------
const CAUSA = { 'água': 'sobretudo água', outra: 'sobretudo sem défice de água', mista: 'mista' };

function blocoAnomalias(a, modo) {
  const pc = a.pct;
  const fr = pc['fraca persistente'];
  const causa = a.causa_dominante
    ? ` · causa ${CAUSA[a.causa_dominante]} <span class="ext">(${a.pct_fracas_agua}% com sinal de água)</span>` : '';
  const extra = [pc['arranque atrasado'] >= 1 ? `${num(pc['arranque atrasado'], 0)}% com arranque atrasado` : '',
    pc['acima da parcela'] >= 1 ? `${num(pc['acima da parcela'], 0)}% acima da parcela` : ''].filter(Boolean).join(' · ');
  return `<div class="anomalias">
      <div class="modo-mapa" role="group" aria-label="O que o mapa mostra">
        <button type="button" data-modo="indice" aria-pressed="${modo !== 'anomalias'}">Valor do índice</button>
        <button type="button" data-modo="anomalias" aria-pressed="${modo === 'anomalias'}">Anomalia face à parcela</button>
      </div>
      <p class="resumo-anom" title="Persistente: mais de 10% abaixo da mediana da parcela em metade ou mais das ${a.semanas} semanas do planalto. Para ver semana a semana, use a barra por cima do mapa ou o separador 'Área fraca' do gráfico.">
        <strong>${num(fr, 1)}%</strong> da área fraca de forma persistente${causa}${extra ? `<br><span class="ext">${extra}</span>` : ''}</p>
    </div>`;
}
// ambito: com quem a parcela é comparada ("na região", ou só as do mesmo destino).
function tira(rotulo, valores, v, fmt, { inverso = false, ambito = 'na região' } = {}) {
  if (v == null || !valores.length) return '';
  const min = valores[0], max = valores[valores.length - 1];
  const x = (a) => (max === min ? 100 : 4 + ((a - min) / (max - min)) * 192);
  const p = percentil(valores, v);
  const pontos = valores.map((a) => `<circle cx="${x(a).toFixed(1)}" cy="10" r="2" fill="#8a6b3e" fill-opacity=".45"/>`).join('');
  return `<div class="tira">
    <div class="rotulo">${rotulo}</div>
    <div class="valor-tira">${fmt(v)}</div>
    <svg viewBox="0 0 200 20" preserveAspectRatio="none" role="img" aria-label="${esc(rotulo)}: percentil ${p} ${esc(ambito)}">
      <line x1="0" x2="200" y1="10" y2="10" stroke="#d8ccaa"/>
      ${pontos}
      <line x1="${x(v)}" x2="${x(v)}" y1="1" y2="19" stroke="#a3311a" stroke-width="2.5"/>
    </svg>
    <div class="valor" title="Percentil ${esc(ambito)}${inverso ? ': mais baixo = mais cedo' : ''}">P${p}</div>
  </div>`;
}

function linha(rotulo, valor, detalhe = '', dica = '') {
  return `<tr${dica ? ` title="${esc(dica)}"` : ''}><th scope="row">${rotulo}</th><td title="${esc(valor ?? '')}"><strong>${esc(valor ?? '—')}</strong></td><td class="dir ext">${detalhe}</td></tr>`;
}

// grupo: parcelas semelhantes (mesma região, mesmo destino, área mais próxima), ou null.
export function vistaParcela(p, reg, analise, pix, estado, { aoVoltar, aoMudarIndice, aoMudarSemana, aoMudarModo, grupo = null }) {
  const m = p.metricas || {};
  const f = p.fenologia || {};
  const d = p.diagnostico || {};
  const dist = grupo ? distribuicoesGrupo(grupo) : analise.distribuicao;
  const prod = p.producao ? Object.values(p.producao).map((x) => x.t_ha) : [];
  const temArea = Boolean(pix && p.anomalias?.serie);
  const indice = estado.i === 'AREA' && !temArea ? 'NDRE' : estado.i;
  const ns = analise.semanas.length;

  // ----- painel esquerdo -----
  esq().innerHTML = `
    <div class="bloco">
      <button class="voltar" type="button" id="btn-voltar">Voltar a ${esc(reg.nome)}</button>
      <h2>Parcela ${p.cul_id}${p.notebook ? '<span class="etiqueta">parcela do notebook</span>' : ''}</h2>
      <p class="sub">${p.par_num ? `Nº ${esc(p.par_num)}` : `PAR_ID ${p.par_id}`} · ${esc(reg.nome)} · ${num(p.area_ha, 2)} ha</p>
      <dl class="factos">
        <div><dt>Score</dt><dd>${p.ok ? num(m.score, 1) : '—'}<small> / 50</small></dd></div>
        <div><dt>Duração do ciclo</dt><dd${p.ok && m.duracao_min !== m.duracao ? ' title="O fim caiu numa lacuna de imagens: a duração fica entre estes dois valores"' : ''}>${p.ok ? duracaoCiclo(m) : '—'}<small> dias</small></dd></div>
        <div><dt>Produção</dt><dd>${prod.length ? `${num(Math.min(...prod), 1)}–${num(Math.max(...prod), 1)}` : '—'}<small> t/ha</small></dd></div>
        <div><dt>Píxeis interiores</dt><dd>${num(p.n_interior, 0)}<small> / ${num(p.n_pixeis, 0)}</small></dd></div>
        <div><dt>Semanas com dados</dt><dd>${p.semanas_validas}<small> / ${p.semanas_total}</small></dd></div>
        <div><dt>Destino provável</dt><dd title="${esc(p.destino?.motivo || '')}">${p.ok ? `<i class="ponto" style="background:${DESTINO_COR[p.destino.provavel]}"></i>${DESTINO_LONGO[p.destino.provavel]}` : '—'}</dd></div>
      </dl>
      ${p.avisos?.length ? `<details class="avisos">
        <summary>${ICONE_AVISO}<span>${p.avisos.length === 1 ? '1 limite desta análise' : `${p.avisos.length} limites desta análise`}</span></summary>
        <ul>${p.avisos.map((a) => `<li>${esc(a)}</li>`).join('')}</ul></details>` : ''}
      ${pix && p.anomalias ? blocoAnomalias(p.anomalias, estado.v) : ''}
    </div>

    <div class="bloco bloco-grafico">
      <div class="cabeca-grafico">
        <h3>Evolução semanal</h3>
        <div class="separadores" role="group" aria-label="Índice">
          ${Object.keys(INDICES).map((k) => `<button type="button" data-i="${k}" aria-pressed="${k === indice}" title="${INDICES[k].nome}: ${INDICES[k].desc}">${k}</button>`).join('')}
          ${temArea ? `<button type="button" data-i="AREA" aria-pressed="${indice === 'AREA'}" title="% da parcela mais de 10% abaixo da mediana, semana a semana">Área fraca</button>` : ''}
        </div>
      </div>
      <div class="prancha prancha-grafico">
      <div class="grafico"><canvas id="graf" role="img" aria-label="${indice === 'AREA' ? 'Percentagem da parcela abaixo da mediana, semana a semana' : `Evolução semanal de ${indice} na parcela e na região`}"></canvas></div>
      <div class="legenda-grafico">
        ${indice === 'AREA'
          ? `<span><i class="chave banda" style="background:#67000d"></i>Com sinal de falta de água</span>
             <span><i class="chave banda" style="background:#ef8a62"></i>Sem sinal de falta de água</span>
             <span>% da parcela &gt; 10% abaixo da mediana</span>`
          : `<span><i class="chave" style="color:#1d2a1f"></i>Parcela</span>
        <span><i class="chave banda"></i>${grupo ? 'Semelhantes P10–P90' : 'Região P10–P90'}</span>
        <span><i class="chave tracejado" style="color:#8a6b3e"></i>${grupo ? 'Mediana das semelhantes' : 'Mediana regional'}</span>
        ${indice === 'NDRE' && f.logistica ? '<span><i class="chave" style="color:#2f6b3a"></i>Dupla logística</span>' : ''}
        <span>I Início · II Pico · III Senescência · IV Fim</span>
        ${f.limiares?.eos_desde ? '<span><i class="chave banda intervalo"></i>Fim algures aqui (sem imagens)</span>' : ''}`}
      </div>
      </div>
      ${pix ? '<p class="nota-mapa">Escolha a semana na barra por cima do mapa ou toque no gráfico.</p>'
      : '<p class="nota-mapa">A grelha de píxeis semana a semana só existe nas parcelas com contorno grosso.</p>'}
    </div>`;

  // ----- painel direito -----
  if (!p.ok) {
    dir().innerHTML = `<div class="bloco"><h3>Sem análise</h3>
      <p class="texto">Esta parcela não tem semanas limpas suficientes para calcular a fenologia. A série semanal à esquerda mostra o que existe.</p></div>`;
  } else {
    const fim = fimDoCiclo(f.limiares, analise.fim_dados);
    const linhasFeno = ['sos', 'pico', 'senescencia', 'eos'].map((k) => {
      const nome = { sos: 'Início (SOS)', pico: 'Pico', senescencia: 'Senescência', eos: 'Fim (EOS)' }[k];
      const dica = { senescencia: 'Início da senescência: NDRE abaixo de 85% do pico (era o EOS do notebook)',
        eos: `Copado verde desaparece: corte, colheita ou maturação completa${fim.dica ? `. ${fim.dica}` : ''}` }[k] || '';
      const lg = k === 'senescencia' ? null : f.logistica;
      const ext = lg && lg[`${k}_ext`] ? '<span class="ext" title="Fora dos dados observados"> ext.</span>' : '';
      const dif = k === 'senescencia' ? null : f.diferenca_dias?.[k];
      const vLim = k === 'eos' ? esc(fim.texto) : (f.limiares?.[k] ? dataCurta(f.limiares[k]) : '—');
      // A logística dentro do intervalo do fim é compatível com os limiares: não é uma diferença.
      const dentro = k === 'eos' && lg?.eos_no_intervalo;
      const vDif = dentro ? '<span title="A dupla logística cai dentro do intervalo do fim">dentro</span>'
        : dif == null ? '—' : `${dif > 0 ? '+' : ''}${dif} d`;
      return `<tr${dica ? ` title="${esc(dica)}"` : ''}><td>${nome}</td><td class="dir">${vLim}</td>
        <td class="dir">${k === 'senescencia' ? '—' : lg ? (lg[k] ? dataCurta(lg[k]) + ext : '—') : '—'}</td>
        <td class="dir${!dentro && dif != null && Math.abs(dif) > 7 ? ' forte' : ''}">${vDif}</td></tr>`;
    }).join('');
    // O score só se compara dentro do mesmo destino (um corte em verde encurta o ciclo).
    // Com grupo de semelhantes, o grupo já é do mesmo destino.
    const grupoScore = grupo ? null : analise.distribuicao_destino?.score?.[p.destino?.provavel];
    const nomeGrupo = p.destino?.provavel === 'silagem' ? 'silagens' : 'grão';
    const fData = (v) => dataCurta(doyParaIso(v));
    const amb = grupo ? 'entre as semelhantes' : 'na região';
    const [vaCurto, vaResto] = (d.vigor_agua || '—').split(':');
    const P = p.producao;
    const dest = p.destino || {};
    const dec = p.ifap?.['2024'];
    const decTxt = !dec ? 'sem registo' : dec.cultura !== 'Milho' ? dec.cultura : (dec.finalidade ? dec.finalidade[0].toUpperCase() + dec.finalidade.slice(1) : 'Milho, sem finalidade');
    const concorda = dec && dec.cultura === 'Milho' && dest.provavel !== 'indeterminado' && dec.finalidade
      ? (dec.finalidade === dest.provavel ? 'coincide' : 'não coincide') : '';

    dir().innerHTML = `
      <div class="bloco">
        <h3>Fenologia: dois métodos</h3>
        <table class="compacta">
          <thead><tr><th>Marco</th><th class="dir">Limiares</th><th class="dir" title="Dupla logística">Logística</th><th class="dir">Dif.</th></tr></thead>
          <tbody>${linhasFeno}</tbody>
        </table>
        <details class="como"><summary>Como se calcula</summary>
          <p>Limiares: SOS quando o SAVI passa 10% da amplitude acima do solo nu; pico no máximo do NDRE;
            início da senescência quando o NDRE cai abaixo de 85% do pico (era o EOS do notebook);
            EOS quando o NDRE desce abaixo de 20% da distância entre o chão e o pico, ou seja, quando o copado verde desaparece (corte, colheita ou maturação completa). O chão é o valor que fica depois do pico (restolho ou solo).
            Se a última semana ainda verde ficou mais de 14 dias antes, o fim é um intervalo: não há imagens limpas entre as duas.
            Dupla logística: as mesmas frações aplicadas à curva ajustada ao NDRE.
            No gráfico, linhas cheias são limiares e tracejadas a dupla logística.</p></details>
      </div>

      <div class="bloco">
        ${grupo
          ? `<h3 title="${esc(`Comparada com as ${grupo.n} parcelas ${grupo.destino ? `de ${grupo.destino} ` : ''}desta região com a área mais próxima da sua, entre ${num(grupo.areaMin, 1)} e ${num(grupo.areaMax, 1)} ha. No mapa têm contorno tracejado. A barra vermelha é esta parcela.`)}">Entre semelhantes <span class="h-nota">${grupo.n} ${grupo.destino ? `de ${grupo.destino}, ` : ''}${num(grupo.areaMin, 0)}–${num(grupo.areaMax, 0)} ha</span></h3>`
          : '<h3>Posição na região <span class="h-nota">barra = esta parcela</span></h3>'}
        ${grupo ? tira('Score', dist.score, m.score, (v) => num(v, 1), { ambito: 'entre as semelhantes' }) : grupoScore
          ? tira(`Score · ${nomeGrupo}`, grupoScore, m.score, (v) => num(v, 1), { ambito: `entre as parcelas de ${p.destino.provavel} da região` })
          : tira('Score', dist.score, m.score, (v) => num(v, 1))}
        ${tira('Início (SOS)', dist.sos_doy, m.sos_doy, fData, { inverso: true, ambito: amb })}
        ${tira('Pico', dist.pico_doy, m.pico_doy, fData, { inverso: true, ambito: amb })}
        ${tira('Fim (EOS)', dist.eos_doy, m.eos_doy, fData, { inverso: true, ambito: amb })}
        ${tira('Duração', dist.duracao, m.duracao, (v) => `${v} d`, { ambito: amb })}
        ${tira('NDMI médio', dist.ndmi_medio_ciclo, m.ndmi_medio_ciclo, (v) => num(v, 2), { ambito: amb })}
      </div>

      <div class="bloco">
        <h3 title="Regras do notebook. Vigor e água leem-se na última semana antes do início da senescência, com a planta ainda verde.">Diagnóstico <span class="h-nota">vigor e água lidos a ${dataCurta(d.semana_leitura)}</span></h3>
        <table class="compacta diag">
          <tbody>
            ${linha('Destino', DESTINO_LONGO[dest.provavel], dest.cultura_inverno ? '+ inverno' : '',
              `${dest.motivo || ''}${dest.cultura_inverno ? '. Teve uma cultura de inverno antes do milho (típico das forragens).' : ''}`)}
            ${linha('IFAP 2024', decTxt, concorda, 'Finalidade declarada ao IFAP em 2024 para esta cultura (os dados de 2025 não têm este campo)')}
            ${d.veredito == null
              ? linha('Pelo score', 'Não se aplica', 'silagem', 'O veredito do notebook usa limites fixos do score, pensados para o ciclo completo do grão. Um corte em verde encurta o ciclo, por isso o score da silagem só se compara com o das outras silagens da região (ver Posição na região).')
              : linha('Pelo score', d.veredito, `nota ${esc(d.nota)}`)}
            ${linha('Ciclo', d.status_ciclo, `${duracaoCiclo(m)} d`, fim.dica)}
            ${linha('Vigor', d.vigor, `NDRE ${num(d.ndre_final, 2)}`, `Lido na última semana antes do início da senescência (${dataCurta(d.semana_leitura)})`)}
            ${linha('Água', d.agua, `NDMI ${num(d.ndmi_final, 2)}`, `Lida na última semana antes do início da senescência (${dataCurta(d.semana_leitura)}). Vigor vs. água: ${d.vigor_agua || '—'}`)}
            ${linha('Uniformidade', d.uniformidade, `dp ${num(m.var_ndre, 3)}`)}
          </tbody>
        </table>
      </div>

      <div class="bloco">
        <h3 title="Nenhum modelo está calibrado com colheitas reais: o intervalo mostra quanto a forma da curva muda o resultado, não é uma previsão.">Produção estimada <span class="h-nota">não calibrada, não é previsão</span></h3>
        <dl class="producao">
          <div><dt>Linear</dt><dd>${num(P.linear.t_ha, 1)}<small> t/ha · ${num(P.linear.t, 0)} t</small></dd></div>
          <div><dt>Michaelis-Menten</dt><dd>${num(P.michaelis_menten.t_ha, 1)}<small> t/ha · ${num(P.michaelis_menten.t, 0)} t</small></dd></div>
          <div><dt>Exponencial</dt><dd>${num(P.exponencial.t_ha, 1)}<small> t/ha · ${num(P.exponencial.t, 0)} t</small></dd></div>
        </dl>
      </div>`;
  }

  document.getElementById('btn-voltar').addEventListener('click', aoVoltar);
  esq().querySelectorAll('.separadores button').forEach((b) => b.addEventListener('click', () => aoMudarIndice(b.dataset.i)));
  esq().querySelectorAll('.modo-mapa button').forEach((b) => b.addEventListener('click', () => {
    esq().querySelectorAll('.modo-mapa button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    aoMudarModo?.(b.dataset.modo);
  }));

  if (indice === 'AREA') {
    desenharAreaFraca(document.getElementById('graf'), {
      semanas: analise.semanas, serie: p.anomalias.serie, fenologia: p.ok ? f : null,
      cursor: estado.s, aoEscolherSemana: aoMudarSemana,
    });
    return;
  }
  desenharGrafico(document.getElementById('graf'), {
    semanas: analise.semanas,
    serie: p.serie[indice],
    banda: grupo ? bandaGrupo(grupo, indice, ns) : analise.bandas[indice],
    nomeBanda: grupo ? 'Semelhantes P10–P90' : undefined,
    nomeMediana: grupo ? 'Mediana das semelhantes' : undefined,
    indice,
    fenologia: p.ok ? f : null,
    cursor: pix ? estado.s : null,
    aoEscolherSemana: pix ? aoMudarSemana : null,
  });
}

// Barra de semanas por cima do mapa: visível só quando há grelha de píxeis.
export function mostrarControloTempo(visivel, semanas, k) {
  const c = document.getElementById('controlo-tempo');
  c.hidden = !visivel;
  if (!visivel) return;
  document.getElementById('sl-semana').max = semanas.length - 1;
  atualizarSemana(k, semanas);
}

export function atualizarSemana(k, semanas) {
  document.getElementById('sl-semana').value = k;
  document.getElementById('out-semana').textContent = dataCurta(semanas[k]);
  document.getElementById('semana-ant').disabled = k <= 0;
  document.getElementById('semana-seg').disabled = k >= semanas.length - 1;
  moverCursor(k, semanas);
  document.querySelectorAll('#pranchas .prancha-fase').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.k) === k)));
}

// ---------------- Pranchas do ciclo ----------------
// A parcela em quatro fases (Início, Pico, Senescência, Fim), desenhada pixel a pixel
// no mesmo enquadramento e à mesma escala, como as pranchas de um folio botânico.
const FASES = [['sos', 'Início'], ['pico', 'Pico'], ['senescencia', 'Senescência'], ['eos', 'Fim']];

function desenharPrancha(canvas, pix, k) {
  const { lin, col, classe, fator } = pix;
  const vals = pix.valores.NDRE?.[k];
  const cfg = INDICES.NDRE;
  canvas.width = col; canvas.height = lin;          // 1 pixel de canvas = 1 pixel de 20 m
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, col, lin);
  for (let i = 0; i < lin; i++) {
    for (let j = 0; j < col; j++) {
      const n = i * col + j;
      if (classe[n] === 0) continue;
      const v = vals && vals[n] != null ? vals[n] / fator : null;
      ctx.fillStyle = v == null ? '#cfc6ad' : corClasse(cfg.cores, cfg.min, cfg.max, v);
      ctx.globalAlpha = classe[n] === 2 ? 1 : 0.45;
      ctx.fillRect(j, i, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
}

export function mostrarPranchas(p, pix, semanas, kAtual, aoEscolher, fimDados) {
  const el = document.getElementById('pranchas');
  const zona = el.parentElement;
  if (!pix || !p.ok) { ocultarPranchas(); return; }
  const lim = p.fenologia.limiares;
  const fim = fimDoCiclo(lim, fimDados);
  const depois = `depois de ${dataCurta(fimDados)}`;
  const ROMANOS = ['I', 'II', 'III', 'IV'];
  el.innerHTML = `<p class="titulo-pranchas"><strong>Pranchas do ciclo</strong><span>a parcela em cada fase, à mesma escala · toque numa para ir a essa semana</span></p>` +
    FASES.map(([chave, nome], n) => {
      const iso = lim[chave];
      const k = iso ? semanas.indexOf(iso) : -1;
      const v = k >= 0 ? p.serie.NDRE[k] : null;
      // Duas fases na mesma semana (ex.: corte em verde: senescência = fim): a segunda remete para a primeira.
      const igual = FASES.slice(0, n).findIndex(([c]) => iso && lim[c] === iso);
      const leitura = v != null ? `NDRE ${num(v, 2)}` : (iso ? 'sem leitura limpa' : 'fora dos dados');
      // O fim visto depois de uma lacuna de imagens é um intervalo: a prancha mostra a semana em que já não havia copado.
      const comIntervalo = chave === 'eos' && lim.eos_desde;
      const quando = comIntervalo ? `entre ${dataCurta(lim.eos_desde)} e ${dataCurta(iso)}, sem imagens limpas no intervalo` : (iso ? dataCurta(iso) : depois);
      const dica = `${ROMANOS[n]} · ${nome}: ${quando} · ${leitura}${igual >= 0 ? ` · mesma semana que ${FASES[igual][1]}` : ''}`;
      return `<button type="button" class="prancha-fase${igual >= 0 ? ' repetida' : ''}" data-k="${k}" ${k < 0 ? 'disabled' : ''} aria-pressed="${k === kAtual}"
          aria-label="${esc(dica)}" title="${esc(dica)}">
        <canvas aria-hidden="true"></canvas>
        <span class="legenda-fase"><span class="num-fase">${ROMANOS[n]}</span> <span class="fase">${nome}</span></span>
        <span class="data">${comIntervalo ? esc(fim.curto) : iso ? dataCurta(iso) : `&gt; ${dataCurta(fimDados)}`}${igual >= 0 ? ` <span class="igual">= ${ROMANOS[igual]}</span>` : ''}</span>
      </button>`;
    }).join('');
  el.querySelectorAll('.prancha-fase').forEach((b) => {
    const k = Number(b.dataset.k);
    if (k >= 0) {
      desenharPrancha(b.querySelector('canvas'), pix, k);
      b.addEventListener('click', () => aoEscolher(k));
    }
  });
  el.hidden = false;
  zona.classList.add('com-pranchas');
}

export function ocultarPranchas() {
  const el = document.getElementById('pranchas');
  el.hidden = true;
  el.innerHTML = '';
  el.parentElement.classList.remove('com-pranchas');
}

export function mostrarErro(msg, aoTentar) {
  esq().innerHTML = `<div class="bloco"><h3>Não foi possível carregar os dados</h3>
    <p class="texto">${esc(msg)}</p><button class="voltar" type="button" id="btn-tentar">Tentar outra vez</button></div>`;
  dir().innerHTML = '';
  document.getElementById('btn-tentar').addEventListener('click', aoTentar);
}
