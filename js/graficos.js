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

/* ---------- exportar os indicadores do Painel como PNG (Canvas 2D puro, sem lib externa) ---------- */
function corResolvida(v) {
  const m = typeof v === 'string' && v.match(/^var\((--[\w-]+)\)$/);
  if (!m) return v || '#94a3b8';
  return (getComputedStyle(document.documentElement).getPropertyValue(m[1]) || '').trim() || '#94a3b8';
}

function desenharDonutCanvas(ctx, cx, cy, raio, segmentos, legendaX, legendaY, legendaW) {
  const total = segmentos.reduce((s, x) => s + x.n, 0);
  let ang = -Math.PI / 2;
  if (!total) {
    ctx.beginPath(); ctx.arc(cx, cy, raio, 0, Math.PI * 2); ctx.fillStyle = '#e2e8f0'; ctx.fill();
  } else {
    segmentos.filter(s => s.n > 0).forEach(s => {
      const fatia = s.n / total * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, raio, ang, ang + fatia); ctx.closePath();
      ctx.fillStyle = corResolvida(s.cor); ctx.fill();
      ang += fatia;
    });
  }
  ctx.beginPath(); ctx.arc(cx, cy, raio * 0.58, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.fillStyle = '#0f172a'; ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(total), cx, cy - 6);
  ctx.font = '11px sans-serif'; ctx.fillStyle = '#64748b'; ctx.fillText('peças', cx, cy + 12);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  let ly = legendaY;
  segmentos.forEach(s => {
    ctx.fillStyle = corResolvida(s.cor); ctx.fillRect(legendaX, ly - 10, 10, 10);
    ctx.fillStyle = '#334155'; ctx.font = '12px sans-serif';
    ctx.fillText(`${s.nome} — ${s.n}`, legendaX + 16, ly);
    ly += 20;
  });
  return ly;
}

function desenharBarrasCanvas(ctx, x, y, w, itens) {
  const rotuloW = 120, valorW = 44, trilhaW = w - rotuloW - valorW;
  itens.forEach(it => {
    ctx.fillStyle = '#475569'; ctx.font = '12px sans-serif'; ctx.textBaseline = 'middle';
    ctx.fillText(it.rotulo, x, y + 10);
    ctx.fillStyle = '#e2e8f0'; ctx.fillRect(x + rotuloW, y + 3, trilhaW, 12);
    ctx.fillStyle = corResolvida(it.cor); ctx.fillRect(x + rotuloW, y + 3, trilhaW * Math.min(100, it.pct) / 100, 12);
    ctx.fillStyle = '#0f172a'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'right';
    ctx.fillText(it.pct + '%', x + w, y + 10);
    ctx.textAlign = 'left';
    y += 28;
  });
  ctx.textBaseline = 'alphabetic';
  return y;
}

function desenharColunasCanvas(ctx, x, y, w, meses) {
  const max = Math.max(1, ...meses.map(m => Math.max(m.abertas, m.encerradas)));
  const alturaMax = 90, larguraMes = w / meses.length;
  meses.forEach((m, i) => {
    const mx = x + i * larguraMes;
    const hA = Math.round(m.abertas * alturaMax / max), hE = Math.round(m.encerradas * alturaMax / max);
    ctx.fillStyle = corResolvida('var(--bad)'); ctx.fillRect(mx + larguraMes / 2 - 11, y + alturaMax - hA, 9, Math.max(2, hA));
    ctx.fillStyle = corResolvida('var(--ok)'); ctx.fillRect(mx + larguraMes / 2 + 2, y + alturaMax - hE, 9, Math.max(2, hE));
    ctx.fillStyle = '#64748b'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(m.rotulo, mx + larguraMes / 2, y + alturaMax + 16);
    ctx.textAlign = 'left';
  });
  return y + alturaMax + 30;
}

async function exportarIndicadoresPNG() {
  const d = S.indicadores;
  if (!d) { alert('Abra o Painel antes de exportar.'); return; }
  const W = 960, barrasH = 40 + Math.max(1, d.galeriasResumo.length) * 28 + 20;
  const colunasH = d.porMes ? 40 + 90 + 40 : 0;
  const H = 70 + 300 + barrasH + colunasH + 30;
  const canvas = document.createElement('canvas');
  const escala = 2;
  canvas.width = W * escala; canvas.height = H * escala;
  const ctx = canvas.getContext('2d'); ctx.scale(escala, escala);
  ctx.fillStyle = '#f1f5f9'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#0f172a'; ctx.font = 'bold 22px sans-serif'; ctx.fillText('Indicadores' + (d.obra ? ' — ' + d.obra : ''), 28, 40);
  ctx.fillStyle = '#64748b'; ctx.font = '12px sans-serif'; ctx.fillText('Emitido em ' + new Date().toLocaleString('pt-BR'), 28, 60);
  let y = 95;
  const cartoes = [
    { titulo: 'Visão geral', seg: d.segVisaoGeral },
    { titulo: 'FD (atuador/redutor)', seg: d.segDocFD },
    { titulo: 'Databook (válvula)', seg: d.segDocDatabook },
  ];
  const cardW = (W - 28 * (cartoes.length + 1)) / cartoes.length;
  cartoes.forEach((c, i) => {
    const x = 28 + i * (cardW + 28);
    ctx.fillStyle = '#ffffff'; arredondado(ctx, x, y, cardW, 260, 10); ctx.fill();
    ctx.fillStyle = '#334155'; ctx.font = 'bold 13px sans-serif'; ctx.fillText(c.titulo, x + 16, y + 26);
    desenharDonutCanvas(ctx, x + cardW * 0.32, y + 150, 50, c.seg, x + cardW * 0.32 + 70, y + 100);
  });
  y += 260 + 20;
  ctx.fillStyle = '#ffffff'; arredondado(ctx, 28, y, W - 56, barrasH, 10); ctx.fill();
  ctx.fillStyle = '#334155'; ctx.font = 'bold 13px sans-serif'; ctx.fillText('Progresso por galeria', 44, y + 26);
  desenharBarrasCanvas(ctx, 44, y + 50, W - 56 - 32, d.galeriasResumo.map(g => ({ rotulo: 'Galeria ' + g.g, pct: g.r.pct, cor: g.r.defeito ? 'var(--bad)' : (g.r.pct === 100 ? 'var(--ok)' : 'var(--warn)') })));
  y += barrasH + 20;
  if (d.porMes) {
    ctx.fillStyle = '#ffffff'; arredondado(ctx, 28, y, W - 56, colunasH, 10); ctx.fill();
    ctx.fillStyle = '#334155'; ctx.font = 'bold 13px sans-serif'; ctx.fillText('Ocorrências nos últimos 6 meses', 44, y + 26);
    desenharColunasCanvas(ctx, 80, y + 40, W - 56 - 120, d.porMes);
  }
  canvas.toBlob(blob => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `indicadores-${new Date().toISOString().slice(0, 10)}.png`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }, 'image/png');
}

function arredondado(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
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
