/* telas-galeria.js — Navegação Galeria -> Filtro -> Posições, conferência em lote e registro de peças. */

/* ---------- mapa da obra (visão geral de todas as galerias/filtros) ---------- */
async function telaMapa() {
  const pos = await carregarPosicoes();
  const galerias = [...new Set(pos.filter(p => p.galeria).map(p => p.galeria))].sort();
  const rTudo = resumoPos(pos);
  const flat = obraFlatUnidade(); const unidade = rotuloUnidade(false), unidadePl = rotuloUnidade(true);
  const blocos = galerias.map(g => {
    const daGaleria = pos.filter(p => p.galeria === g);
    const filtros = [...new Set(daGaleria.map(p => p.filtro_numero))].sort((a,b) => a - b);
    const rg = resumoPos(daGaleria);
    const cab = flat ? `<b>${esc(unidadePl)}</b>` : `<a href="#/g/${esc(g)}"><b>Galeria ${esc(g)}</b></a>`;
    return `<div class="mapa-galeria">
      <div class="mapa-galeria-cab">${cab}
        <span class="mapa-galeria-resumo">${rg.inst}/${rg.prev} (${rg.pct}%)${rg.defeito ? ` · <span class="tg bad">${rg.defeito} defeito</span>` : ''}${rg.docPend ? ` · <span class="tg warn">${rg.docPend} sem doc</span>` : ''}${rg.atrasados ? ` · <span class="tg bad">${rg.atrasados} atrasado(s)</span>` : ''}</span></div>
      <div class="mapa-filtros">${filtros.map(n => {
        const pf = daGaleria.filter(p => p.filtro_numero === n);
        const rf = resumoPos(pf);
        const rotulo = flat ? `${unidade} ${String(n).padStart(2,'0')}` : pf[0].filtro;
        const cls = rf.defeito ? 'bad' : (rf.pct === 100 ? 'ok' : (rf.inst ? 'warn' : 'vazio'));
        const titulo = `${rotulo}: ${rf.inst} de ${rf.prev} peças (${rf.pct}%)${rf.defeito ? ` · ${rf.defeito} com defeito` : ''}${rf.semSn ? ` · ${rf.semSn} sem SN` : ''}${rf.docPend ? ` · ${rf.docPend} sem doc. técnica` : ''}${rf.atrasado ? ' · ATRASADO frente à previsão' : ''}`;
        return `<a class="mapa-tile ${cls}" href="#/f/${esc(g)}/${n}" title="${esc(titulo)}" style="${rf.atrasado ? 'outline:2px solid #dc2626;outline-offset:-2px' : ''}">
          <span class="mapa-n">${String(n).padStart(2,'0')}</span>
          <span class="mapa-pct">${rf.pct}%</span>
          ${rf.docPend ? '<span class="mapa-dot" title="Documentação técnica pendente"></span>' : ''}
        </a>`;
      }).join('')}</div>
    </div>`;
  }).join('');
  return moldura('mapa', `
    <h1>Mapa da obra</h1>
    <div class="sub">${rTudo.inst} de ${rTudo.prev} peças instaladas no total (${rTudo.pct}%)${rTudo.defeito ? ` · <span class="tg bad">${rTudo.defeito} com defeito</span>` : ''}${rTudo.docPend ? ` · <span class="tg warn">${rTudo.docPend} sem doc. técnica</span>` : ''}</div>
    <div class="mapa-legenda">
      <span><i class="mapa-dot-leg ok"></i> Completo</span>
      <span><i class="mapa-dot-leg warn"></i> Em andamento</span>
      <span><i class="mapa-dot-leg bad"></i> Com defeito</span>
      <span><i class="mapa-dot-leg vazio"></i> Sem peças ainda</span>
      <span><i class="mapa-dot"></i> Doc. técnica pendente</span>
    </div>
    <div class="mapa-obra">${blocos || '<div class="vazio">Nenhuma galeria cadastrada.</div>'}</div>`);
}

/* ---------- galeria (12 filtros) ---------- */
async function telaGaleria(g) {
  const pos = await carregarPosicoes();
  const galerias = [...new Set(pos.filter(p => p.galeria).map(p => p.galeria))];
  const daGaleria = pos.filter(p => p.galeria === g);
  const filtros = [...new Set(daGaleria.map(p => p.filtro_numero))].sort((a,b) => a - b);
  const rg = resumoPos(daGaleria);
  const flat = obraFlatUnidade(); const unidade = rotuloUnidade(false), unidadePl = rotuloUnidade(true);
  return moldura('filtros', `
    ${flat ? '' : `<div class="chips">${galerias.map(x => `<a class="chip ${x === g ? 'on' : ''}" href="#/g/${esc(x)}">Galeria ${esc(x)}</a>`).join('')}</div>`}
    <h1>${flat ? unidadePl : 'Galeria ' + esc(g)}</h1><div class="sub">${filtros.length} ${unidadePl.toLowerCase()} · ${rg.inst} de ${rg.prev} peças instaladas (${rg.pct}%)</div>
    <h2>${unidadePl}</h2>
    <div class="grade">${filtros.map(n => {
      const pf = daGaleria.filter(p => p.filtro_numero === n); const rf = resumoPos(pf);
      const rotulo = flat ? `${unidade} ${String(n).padStart(2,'0')}` : pf[0].filtro;
      return `<a class="bloco" href="#/f/${esc(g)}/${n}"><div class="t">${esc(rotulo)}</div>
        <div class="m">${rf.inst} de ${rf.prev} peças</div>${barra(rf.pct)}
        <div class="tags">${rf.pct === 100 ? '<span class="tg ok">completo</span>' : ''}${rf.defeito ? `<span class="tg bad">${rf.defeito} defeito</span>` : ''}${rf.semSn ? `<span class="tg warn">${rf.semSn} sem SN</span>` : ''}${rf.atrasado ? '<span class="tg bad">⚠ atrasado</span>' : ''}</div></a>`;
    }).join('') || `<div class="vazio">Nenhum ${unidade.toLowerCase()} nesta ${flat ? 'obra' : 'galeria'}.</div>`}</div>`);
}

/* Agrupa posições consecutivas (já ordenadas por item) que compartilham o mesmo
   número de item — hoje só acontece nos decantadores (válvula automatizada +
   válvula manual da mesma posição física). */
function agruparPorItem(lista) {
  const grupos = [];
  for (const p of lista) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo[0].item === p.item) ultimo.push(p); else grupos.push([p]);
  }
  return grupos;
}

/* ---------- filtro (8 posições) ---------- */
async function telaFiltro(g, n) {
  const pos = await carregarPosicoes();
  const pf = pos.filter(p => p.galeria === g && p.filtro_numero === Number(n));
  if (!pf.length) return moldura('filtros', '<div class="vazio">Filtro não encontrado.</div>');
  const rf = resumoPos(pf);
  const nums = [...new Set(pos.filter(p => p.galeria === g).map(p => p.filtro_numero))].sort((a,b) => a - b);
  const i = nums.indexOf(Number(n));
  const ant = nums[i - 1], prox = nums[i + 1];
  const ordenadas = pf.slice().sort((a,b) => (a.item ?? 99) - (b.item ?? 99));
  definirFolha('retrato');
  const flat = obraFlatUnidade();
  const rotulo = flat ? `${rotuloUnidade(false)} ${String(n).padStart(2,'0')}` : pf[0].filtro;
  return moldura('filtros', `
    <div class="nao-imprimir">
      <div class="trilha"><a href="#/">Painel</a> › ${flat ? '' : `<a href="#/g/${esc(g)}">Galeria ${esc(g)}</a> › `}${esc(rotulo)}</div>
      <div class="linha"><h1>${flat ? esc(rotulo) : `Galeria ${esc(g)} · ${esc(rotulo)}`}</h1><span class="esp"></span>
        ${pode() ? `<button class="bt peq" data-conferir="${esc(g)}|${esc(n)}" title="Corrigir os SNs do filtro de uma vez, conferindo com a folha de campo">✓ Conferir com a folha</button>` : ''}
        <button class="bt peq" data-pdf title="Gera um PDF desta mesma tela, pra levar no campo ou arquivar">🖨 Gerar PDF</button>
        ${ant ? `<a class="bt peq" href="#/f/${esc(g)}/${ant}">‹ ${flat ? String(ant).padStart(2,'0') : esc(g)+String(ant).padStart(2,'0')}</a>` : ''}
        ${prox ? `<a class="bt peq" href="#/f/${esc(g)}/${prox}">${flat ? String(prox).padStart(2,'0') : esc(g)+String(prox).padStart(2,'0')} ›</a>` : ''}</div>
      <div class="sub">${rf.inst} de ${rf.prev} peças instaladas (${rf.pct}%)${rf.semSn ? ` · <span class="tg warn">${rf.semSn} sem SN</span>` : ''}${rf.docPend ? ` · <span class="tg bad">${rf.docPend} sem doc. técnica (FD/Databook)</span>` : ''}</div>
      ${barra(rf.pct)}
      <div class="linha" style="margin-top:8px;gap:8px">
        <label style="display:flex;align-items:center;gap:6px;font-size:13px;color:var(--ink2)">Previsão de conclusão:
          ${pode()
            ? `<input type="date" data-filtro-previsao="${esc(pf[0].filtro_id || '')}" value="${esc(rf.previsao || '')}">`
            : (rf.previsao ? esc(new Date(rf.previsao + 'T00:00').toLocaleDateString('pt-BR')) : '—')}
        </label>
        ${rf.pct === 100 ? '' : rf.atrasado ? '<span class="tg bad">⚠ Atrasado</span>' : (rf.previsao ? '<span class="tg ok">No prazo</span>' : '')}
      </div>
    </div>
    <div class="so-impressao rel-cab">
      <div><h1>${flat ? esc(rotulo) : `Galeria ${esc(g)} · ${esc(rotulo)}`}</h1>
        <div class="sub">${esc(S.obraAtual?.nome || '')} · ${rf.inst} de ${rf.prev} peças instaladas (${rf.pct}%)${rf.docPend ? ` · ${rf.docPend} sem doc. técnica` : ''}</div></div>
      <div class="meta">Emitido em ${fmtDH(new Date().toISOString())}<br>por ${esc(emitidoPor())}</div>
    </div>
    <div class="posicoes" style="margin-top:14px">${agruparPorItem(ordenadas).map(cardPosicaoGrupo).join('')}</div>`);
}

function linhaPeca(p, t, rotuloOverride) {
  const k = t.toLowerCase(); const cor = TIPO_COR[t] || TIPO_COR.OUTRO, ico = TIPO_ICONE[t] || TIPO_ICONE.OUTRO;
  const nome = rotuloOverride || tipoNome(t);
  if (!p[k + '_id']) return `<div class="peca vazia" style="--tc:${cor}"><span class="tp"><span class="tipo-ico">${ico}</span>${esc(nome)}</span><span class="falta">não instalado</span></div>`;
  const sn = p[k + '_sn'];
  const dadosExtra = [p[k + '_fabricante'], p[k + '_tag']].filter(Boolean).map(esc).join(' · ');
  const docTipo = DOC_TECNICO_POR_TIPO[t];
  const docStatus = docTipo ? (p[k + '_doc'] || 'pendente') : null;
  const docBadge = docStatus && docStatus !== 'recebido'
    ? `<span class="tg ${TAG_STATUS_DOC[docStatus]}" title="${esc(DOC_TECNICO_NOME[docTipo])}: ${esc(ROTULO_STATUS_DOC[docStatus])}">${esc(DOC_TECNICO_NOME[docTipo])}: ${esc(ROTULO_STATUS_DOC[docStatus])}</span>` : '';
  const sp = p[k + '_doc_sharepoint'];
  // Discreto: só o admin vê, sem texto "lançar", some da tela depois de marcado (e nunca aparece no PDF/impressão).
  const tagSp = docTipo && admin() && !sp
    ? `<button type="button" class="nao-imprimir" style="cursor:pointer;border:none;background:none;padding:0 2px;opacity:.35;font-size:11px;vertical-align:middle" data-doc-sharepoint="${p[k + '_id']}" title="Marcar que já foi lançado no SharePoint (só você vê isso)">📁</button>` : '';
  return `<div class="peca" data-ir="#/e/${p[k + '_id']}" role="link" tabindex="0" style="--tc:${cor}">
    <span class="tp"><span class="tipo-ico">${ico}</span>${esc(nome)}</span>
    <span class="lin"><span class="sn">${sn ? esc(sn) : '<span class="tg warn">SN pendente</span>'}</span>${pill(p[k + '_status'])}${docBadge}${tagSp}</span>
    <span class="tp"></span><span class="det">${dadosExtra}${p[k + '_modelo'] ? ' · ' + esc(p[k + '_modelo']) : ''}</span></div>`;
}
function cardPosicao(p) {
  const temDefeito = ['valvula','atuador','redutor'].some(k => DEFEITO.includes(p[k + '_status']));
  const cls = temDefeito ? 'alerta' : (p.tipos_pendentes.length ? 'incompleta' : 'completa');
  const pecas = p.tipos_previstos.slice().sort((a,b) => TIPOS_ORDEM.indexOf(a) - TIPOS_ORDEM.indexOf(b)).map(t => linhaPeca(p, t)).join('');
  const faltam = p.tipos_pendentes.map(tipoNome).join(', ');
  return `<div class="pos ${cls}">
    <div class="cab"><span class="item">${esc(p.item ?? '•')}</span>
      <div style="flex:1;min-width:0"><div class="nome">${esc(p.descricao)}</div>
      <div class="loc">${esc(p.tag_local)}${p.tag_consorcio ? ' · CEDAE: ' + esc(p.tag_consorcio) : ''}${p.nivel === 'SUPERIOR' ? ' · <b style="color:#1e40af">galeria superior</b>' : ''}</div></div>
      ${p.ocorrencias_abertas > 0 ? `<span class="tg bad">${p.ocorrencias_abertas} ocorr.</span>` : ''}</div>
    ${pecas}
    <div class="rod">
      ${p.tipos_pendentes.length ? `<span class="sub">Falta: ${esc(faltam)}</span>` : '<span class="tg ok">Conjunto completo</span>'}
      <span class="esp"></span>
      ${pode() && p.tipos_pendentes.length ? `<button class="bt pri peq" data-registrar="${p.posicao_id}">+ Registrar peças</button>` : ''}
    </div></div>`;
}
/* Quando duas posições do banco representam a mesma posição física (ex.: válvula
   automatizada + válvula manual de um decantador, mesmo número "item"), mostra as
   duas juntas num card só, em vez de dois cards separados. */
function cardPosicaoGrupo(grupo) {
  if (grupo.length === 1) return cardPosicao(grupo[0]);
  const rotuloSub = p => p.tipos_previstos.includes('ATUADOR') ? 'automatizada' : 'manual';
  const temDefeito = grupo.some(p => ['valvula','atuador','redutor'].some(k => DEFEITO.includes(p[k + '_status'])));
  const pendentesTotal = grupo.reduce((n, p) => n + p.tipos_pendentes.length, 0);
  const cls = temDefeito ? 'alerta' : (pendentesTotal ? 'incompleta' : 'completa');
  const ocorrAbertas = grupo.reduce((n, p) => n + (p.ocorrencias_abertas || 0), 0);
  const pecas = grupo.map(p => p.tipos_previstos.slice().sort((a,b) => TIPOS_ORDEM.indexOf(a) - TIPOS_ORDEM.indexOf(b))
    .map(t => linhaPeca(p, t, t === 'VALVULA' ? `${tipoNome(t)} (${rotuloSub(p)})` : tipoNome(t))).join('')).join('');
  const faltam = grupo.filter(p => p.tipos_pendentes.length)
    .map(p => p.tipos_pendentes.map(tipoNome).join('/') + ` (${rotuloSub(p)})`).join(', ');
  const nomeBase = grupo[0].descricao.replace(/\s*\(válvula (automatizada|manual)\)\s*$/i, '');
  const locs = grupo.map(p => p.tag_local).join(' / ');
  return `<div class="pos ${cls}">
    <div class="cab"><span class="item">${esc(grupo[0].item ?? '•')}</span>
      <div style="flex:1;min-width:0"><div class="nome">${esc(nomeBase)}</div>
      <div class="loc">${esc(locs)}${grupo[0].tag_consorcio ? ' · CEDAE: ' + esc(grupo[0].tag_consorcio) : ''}</div></div>
      ${ocorrAbertas > 0 ? `<span class="tg bad">${ocorrAbertas} ocorr.</span>` : ''}</div>
    ${pecas}
    <div class="rod">
      ${pendentesTotal ? `<span class="sub">Falta: ${esc(faltam)}</span>` : '<span class="tg ok">Conjunto completo</span>'}
      <span class="esp"></span>
      ${pode() ? grupo.filter(p => p.tipos_pendentes.length).map(p => `<button class="bt pri peq" data-registrar="${p.posicao_id}">+ Reg. ${rotuloSub(p) === 'automatizada' ? 'Aut.' : 'Man.'}</button>`).join('') : ''}
    </div></div>`;
}

/* ---------- conferência em campo: corrige vários SNs de uma vez ---------- */
const SIT_CURTA = { SEM_PLACA:'Sem placa', ILEGIVEL:'Placa ilegível', PENDENTE:'A conferir' };
async function abrirConferencia(g, n) {
  const pos = await carregarPosicoes(true); const eq = await carregarEquip(true);
  const pf = pos.filter(p => p.galeria === g && p.filtro_numero === Number(n)).sort((a,b) => (a.item ?? 99) - (b.item ?? 99));
  const linhas = [];
  for (const p of pf) for (const t of TIPOS_ORDEM) {
    const id = p[t.toLowerCase() + '_id']; const e = id && eq.find(x => x.id === id);
    if (e) linhas.push({ p, t, e, tp: S.ref.tipos.find(x => x.codigo === t) });
  }
  if (!linhas.length) return toast('Nenhuma peça instalada neste filtro.');
  const atualTxt = e => e.numero_serie || SIT_CURTA[e.situacao_sn] || 'pendente';
  let html = '', ultima = null;
  linhas.forEach((l, i) => {
    if (l.p !== ultima) { ultima = l.p; html += `<div class="conf-pos"><span>${esc(l.p.item ?? '•')} · ${esc(l.p.descricao)}</span><span class="loc mono" style="font-weight:400;font-size:12px;color:var(--ink2)">${esc(l.p.tag_local)}</span></div>`; }
    const sit = l.e.numero_serie ? '' : (l.e.situacao_sn || 'PENDENTE');
    html += `<div class="conf-l" data-i="${i}">
      <span class="tp" title="${esc(l.e.tag_rastreio)}">${esc(l.tp?.nome || l.t)}</span>
      <span class="atual" title="Valor atual no app (${esc(l.e.tag_rastreio)})">${esc(atualTxt(l.e))}</span>
      <span class="seta">→</span>
      <input data-sn value="${esc(l.e.numero_serie || '')}" ${sit ? 'disabled' : ''} autocomplete="off" aria-label="SN na folha" placeholder="SN da folha" ${l.tp?.formato_sn === '^[0-9]{5}$' ? 'inputmode="numeric" maxlength="5"' : ''}>
      <select data-sit aria-label="Situação"><option value="">SN da placa</option>${Object.entries(SIT_CURTA).map(([k,v]) => `<option value="${k}" ${k === sit ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <span class="msg hide"></span></div>`;
  });
  const corpo = `
    <div class="info"><b>Como usar:</b> com a folha de campo na mão, confira linha por linha. À esquerda está o que o app tem hoje; à direita, digite o SN que está na folha (ou escolha "Sem placa" / "A conferir"). O que mudar fica <b style="background:#fef9c3">amarelo</b>.<br>
    Ao salvar, <b>tudo é gravado junto</b>: SNs trocados entre peças se resolvem sozinhos. Se algo estiver errado, nada é gravado.</div>
    <div data-erro></div>
    <div class="campo"><label>Referência da conferência (vai para o histórico de cada peça corrigida)</label>
      <input name="ref" required maxlength="200" value="Conferência em campo ${esc(new Date().toLocaleDateString('pt-BR'))} — folha ${esc(pf[0].filtro)}"></div>
    ${html}
    <div class="conf-resumo" data-resumo></div>`;
  const ler = form => linhas.map((l, i) => {
    const row = form.querySelector(`.conf-l[data-i="${i}"]`);
    const sit = row.querySelector('[data-sit]').value;
    const sn = sit ? '' : row.querySelector('[data-sn]').value.replace(/\s+/g, '').toUpperCase();
    const mudou = sit ? (!!l.e.numero_serie || sit !== l.e.situacao_sn) : sn !== (l.e.numero_serie || '');
    return { l, row, sit, sn, mudou };
  });
  const validar = form => {
    const v = ler(form); const erros = [];
    const finais = {};
    v.forEach(x => { const sn = x.sit ? null : (x.sn || x.l.e.numero_serie || null); if (sn) (finais[x.l.t + '|' + sn] ||= []).push(x); });
    v.forEach(x => {
      let msg = '';
      if (x.mudou && !x.sit && !x.sn) msg = 'Digite o SN da folha ou escolha a situação (ex.: "A conferir").';
      else if (x.mudou && x.sn && x.l.tp?.formato_sn && !(new RegExp(x.l.tp.formato_sn)).test(x.sn)) msg = `Formato inválido: ${x.l.tp.formato_sn_descricao || x.l.tp.formato_sn}.`;
      else if (!x.sit && x.sn && finais[x.l.t + '|' + x.sn]?.length > 1) msg = `O SN ${x.sn} ficou em duas peças: ${finais[x.l.t + '|' + x.sn].map(y => `${y.l.p.item} · ${y.l.p.descricao}`).join(' e ')}.`;
      x.row.classList.toggle('mudou', x.mudou && !msg); x.row.classList.toggle('ruim', !!msg);
      const m = x.row.querySelector('.msg'); m.textContent = msg; m.classList.toggle('hide', !msg);
      if (msg) erros.push(msg);
    });
    const mud = v.filter(x => x.mudou);
    form.querySelector('[data-resumo]').innerHTML = mud.length
      ? `<b>${mud.length} correção(ões) a gravar:</b><ul style="margin:6px 0 0;padding-left:18px">${mud.map(x => `<li>${esc(x.l.p.tag_local)} · ${esc(x.l.tp?.nome || x.l.t)} (${esc(x.l.e.tag_rastreio)}): ${esc(atualTxt(x.l.e))} → ${esc(x.sit ? SIT_CURTA[x.sit] : x.sn)}</li>`).join('')}</ul>`
      : '<span class="sub">Nenhuma diferença até agora. Se tudo bate com a folha, é só fechar.</span>';
    return { mud, erros };
  };
  modal(`Conferir ${pf[0].filtro} com a folha`, corpo, 'Gravar correções', async (form, erro) => {
    const { mud, erros } = validar(form);
    if (erros.length) return erro('Há linhas em vermelho. Corrija antes de gravar.');
    if (!mud.length) return erro('Nenhuma diferença para gravar.');
    const itens = mud.map(x => x.sit ? { equipamento_id: x.l.e.id, situacao_sn: x.sit } : { equipamento_id: x.l.e.id, numero_serie: x.sn });
    const nGrav = await q(sb.rpc('corrigir_sn_lote', { p_itens: itens, p_motivo: new FormData(form).get('ref').trim() }));
    invalidar(); toast(`${nGrav} correção(ões) gravada(s) no ${pf[0].filtro}.`); return true;
  }, form => {
    form.classList.add('larga');
    form.addEventListener('input', () => validar(form));
    form.addEventListener('change', ev => {
      if (ev.target.matches('[data-sit]')) {
        const inp = ev.target.closest('.conf-l').querySelector('[data-sn]');
        inp.disabled = !!ev.target.value; if (ev.target.value) inp.value = ''; else inp.focus();
      }
      validar(form);
    });
    validar(form);
  });
}
/* ---------- registrar peças de uma posição ---------- */
async function abrirRegistrar(posId) {
  const p = S.posicoes.find(x => x.posicao_id === posId);
  const tipos = p.tipos_pendentes.slice().sort((a,b) => TIPOS_ORDEM.indexOf(a) - TIPOS_ORDEM.indexOf(b));
  const eq = equipDaObra(await carregarEquip());
  const estoque = t => eq.filter(e => e.tipo_codigo === t && !e.posicao_id && e.status_codigo !== 'BAIXADO');
  const fabOpts = t => S.ref.fabricantes.map(f => `<option value="${f.id}" ${f.nome === FAB_PADRAO[t] ? 'selected' : ''}>${esc(f.nome)}</option>`).join('');
  const blocoTipo = (t, i) => {
    const tp = S.ref.tipos.find(x => x.codigo === t); const est = estoque(t);
    const cor = TIPO_COR[t] || TIPO_COR.OUTRO, ico = TIPO_ICONE[t] || TIPO_ICONE.OUTRO;
    const progresso = tipos.length > 1 ? `<span class="sub" style="font-weight:400;margin-left:8px">peça ${i + 1} de ${tipos.length}</span>` : '';
    return `<fieldset class="pc" data-tipo="${t}" style="--tc:${cor}"><legend><span class="tipo-ico">${ico}</span>${esc(tp.nome)}${progresso}</legend>
      ${est.length ? `<div class="seg"><label><input type="radio" name="${t}_modo" value="nova" checked><span>Nova peça</span></label><label><input type="radio" name="${t}_modo" value="estoque"><span>Do estoque (${est.length})</span></label></div>` : `<input type="hidden" name="${t}_modo" value="nova">`}
      <div data-painel="nova">
        <div class="dupla">
          <div class="campo"><label>Fabricante</label><select name="${t}_fab" data-fab-de="${t}">${fabOpts(t)}</select></div>
          <div class="campo"><label>SN da placa</label><input class="sninput" name="${t}_sn" autocomplete="off" ${tp.formato_sn === '^[0-9]{5}$' ? 'inputmode="numeric" maxlength="5"' : ''} placeholder="${esc(tp.formato_sn_descricao ? tp.formato_sn_descricao.replace(/^.*ex\.:\s*/,'').replace(/\)$/,'') : '')}"></div>
        </div>
        ${tp.formato_sn_descricao ? `<div class="campo" style="margin-top:-8px"><span class="dica">Formato: ${esc(tp.formato_sn_descricao)}</span></div>` : ''}
        <div class="campo"><label>Modelo</label><select name="${t}_modelo">${opcoesModelo(t, S.ref.fabricantes.find(f => f.nome === FAB_PADRAO[t])?.id || S.ref.fabricantes[0]?.id, null)}</select></div>
        <label class="chk"><input type="checkbox" name="${t}_semsn"> Sem SN (placa caiu, ilegível ou não conferida)</label>
        <div data-semsn class="hide">
          <div class="campo"><label>Situação</label><select name="${t}_situacao">${Object.entries(SITUACAO_SN).map(([k,v]) => `<option value="${k}" ${k === 'SEM_PLACA' ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
          <div class="campo"><label>Motivo / observação (obrigatório)</label><input name="${t}_motivo" placeholder="Ex.: placa caiu durante a montagem"></div>
        </div>
        ${t === 'VALVULA' ? `<div class="dupla"><div class="campo"><label>Tipo de válvula</label><input name="${t}_tipo_valvula" value="Borboleta"></div><div class="campo"><label>Tamanho (pol)</label><input name="${t}_tamanho_pol" inputmode="decimal" placeholder="28"></div></div>` : ''}
      </div>
      ${est.length ? `<div data-painel="estoque" class="hide"><div class="campo"><label>Peça em estoque</label><select name="${t}_estoque"><option value="">Selecione…</option>${est.map(e => `<option value="${e.id}">${esc(e.tag_rastreio)} · SN ${esc(e.numero_serie || 'pendente')} · ${esc(e.fabricante)} · ${esc(stInfo(e.status_codigo).nome)}</option>`).join('')}</select></div></div>` : ''}
    </fieldset>`;
  };
  const corpo = `
    <div class="sub" style="margin-bottom:12px"><b class="mono">${esc(p.tag_local)}</b> · ${esc(p.descricao)}</div>
    <div class="info">Preencha só as peças que você está registrando agora. As que ficarem em branco continuam pendentes.</div>
    <div data-erro></div>
    ${tipos.map(blocoTipo).join('')}
    <div class="dupla">
      <div class="campo"><label>Data da instalação</label><input type="date" name="data" value="${hoje()}" max="${hoje()}" required></div>
      <div class="campo"><label>Situação</label><select name="status">
        <option value="INSTALADO_NAO_COMISSIONADO">Instalado — não comissionado</option><option value="EM_OPERACAO">Em operação</option></select></div>
    </div>
    <div class="campo"><label>Responsável</label><input name="responsavel" value="${esc(S.perfil.nome)}" required></div>`;
  modal('Registrar peças', corpo, 'Salvar', async (form, mostrarErro) => {
    const f = new FormData(form); const itens = [];
    for (const t of tipos) {
      const tp = S.ref.tipos.find(x => x.codigo === t);
      if (f.get(`${t}_modo`) === 'estoque') {
        if (f.get(`${t}_estoque`)) itens.push({ equipamento_id: f.get(`${t}_estoque`) });
        continue;
      }
      const sn = (f.get(`${t}_sn`) || '').replace(/\s+/g, '').toUpperCase();
      const semSn = f.get(`${t}_semsn`) === 'on';
      if (!sn && !semSn) continue;
      const item = { tipo_codigo: t, fabricante_id: f.get(`${t}_fab`), dados_placa: {} };
      if (f.get(`${t}_modelo`)) item.modelo_id = f.get(`${t}_modelo`);
      if (semSn) {
        const motivo = (f.get(`${t}_motivo`) || '').trim();
        if (!motivo) return mostrarErro(`${tp.nome}: informe o motivo da falta do SN.`);
        Object.assign(item, { situacao_sn: f.get(`${t}_situacao`), sn_observacao: motivo });
      } else {
        if (tp.formato_sn && !(new RegExp(tp.formato_sn)).test(sn)) return mostrarErro(`${tp.nome}: SN "${sn}" fora do padrão (${tp.formato_sn_descricao}).`);
        item.numero_serie = sn;
      }
      if (t === 'VALVULA') {
        if (f.get('VALVULA_tipo_valvula')) item.dados_placa.tipo_valvula = f.get('VALVULA_tipo_valvula').trim();
        if (f.get('VALVULA_tamanho_pol')) item.dados_placa.tamanho_pol = f.get('VALVULA_tamanho_pol').trim();
      }
      itens.push(item);
    }
    if (!itens.length) return mostrarErro('Nenhuma peça preenchida. Informe o SN, marque "Sem SN" ou escolha do estoque.');
    const res = await q(sb.rpc('instalar_conjunto', {
      p_posicao_id: posId, p_itens: itens, p_responsavel: f.get('responsavel').trim(),
      p_data: dataParaTs(f.get('data')), p_status: f.get('status')
    }));
    invalidar(); await carregarPosicoes(true);
    toast(`${res.length} peça(s) registrada(s): ${res.map(r => r.tag_rastreio).join(', ')}`);
    return true;
  }, el => {
    el.querySelectorAll('fieldset.pc').forEach(fs => {
      fs.addEventListener('change', ev => {
        if (ev.target.dataset?.fabDe) { const t2 = ev.target.dataset.fabDe; fs.querySelector(`[name=${t2}_modelo]`).innerHTML = opcoesModelo(t2, ev.target.value, null); }
        if (ev.target.name?.endsWith('_modo')) fs.querySelectorAll('[data-painel]').forEach(d => d.classList.toggle('hide', d.dataset.painel !== ev.target.value));
        if (ev.target.name?.endsWith('_semsn')) {
          fs.querySelector('[data-semsn]').classList.toggle('hide', !ev.target.checked);
          const sn = fs.querySelector('.sninput'); sn.disabled = ev.target.checked; if (ev.target.checked) sn.value = '';
        }
      });
    });
  });
}
