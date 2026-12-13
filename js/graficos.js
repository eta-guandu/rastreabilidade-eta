/* graficos.js — pequenos gráficos construídos à mão (sem biblioteca externa),
   usando as mesmas cores/variáveis já definidas em estilos.css (--ok/--warn/--bad/--acc),
   pra ficar consistente com o resto do app e não depender de internet pra carregar lib. */

/* ---------- rosca (donut) via conic-gradient ---------- */
function donut(segmentos, rotuloCentro) {
  // segmentos: [{ n, cor, nome }]
  const total = segmentos.reduce((s, x) => s + x.n, 0);
  let acc = 0;
  const partes = segmentos.filter(s => s.n > 0).map(s => {
    const de = acc, ate = acc + (total ? s.n * 100 / total : 0);
    acc = ate;
    return `${s.cor} ${de}% ${ate}%`;
  });
  const grad = partes.length ? partes.join(', ') : 'var(--line) 0% 100%';
  return `<div class="grafico-donut">
    <div class="donut" style="background:conic-gradient(${grad})"><div class="donut-centro"><b>${total}</b><small>${esc(rotuloCentro)}</small></div></div>
    <div class="donut-legenda">${segmentos.map(s => `<span><i style="background:${s.cor}"></i>${esc(s.nome)} <b>${s.n}</b></span>`).join('')}</div>
  </div>`;
}

/* ---------- barras horizontais (ex.: progresso por galeria) ---------- */
function barrasHoriz(itens) {
  // itens: [{ rotulo, pct, cor, detalhe }]
  return `<div class="grafico-barras">${itens.map(it => `
    <a class="gb-linha" ${it.href ? `href="${it.href}"` : ''} title="${esc(it.detalhe || '')}">
      <span class="gb-rotulo">${esc(it.rotulo)}</span>
      <div class="gb-trilha"><i style="width:${it.pct}%;background:${it.cor}"></i></div>
      <span class="gb-valor">${it.pct}%</span>
    </a>`).join('') || '<div class="vazio">Sem dados.</div>'}</div>`;
}

/* ---------- colunas por mês (ex.: ocorrências abertas/encerradas) ---------- */
function colunasMes(meses) {
  // meses: [{ rotulo, abertas, encerradas }]
  const max = Math.max(1, ...meses.map(m => Math.max(m.abertas, m.encerradas)));
  return `<div class="grafico-colunas">
    <div class="gc-legenda"><span><i style="background:var(--bad)"></i>Abertas</span><span><i style="background:var(--ok)"></i>Encerradas</span></div>
    <div class="gc-area">${meses.map(m => `
      <div class="gc-mes" title="${esc(m.rotulo)}: ${m.abertas} aberta(s) · ${m.encerradas} encerrada(s)">
        <div class="gc-cols">
          <i style="height:${Math.round(m.abertas * 100 / max)}%;background:var(--bad)"></i>
          <i style="height:${Math.round(m.encerradas * 100 / max)}%;background:var(--ok)"></i>
        </div>
        <span class="gc-rotulo">${esc(m.rotulo)}</span>
      </div>`).join('')}</div>
  </div>`;
}

/* ---------- últimos N meses (rótulo + chave AAAA-MM), do mais antigo pro mais novo ---------- */
function ultimosMeses(n) {
  const hoje = new Date(), arr = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
    arr.push({
      chave: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      rotulo: d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''),
    });
  }
  return arr;
}
