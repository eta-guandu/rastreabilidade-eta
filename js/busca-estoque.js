/* busca-estoque.js — Busca global, estoque (peças fora de posição) e recebimento de peças. */

/* ---------- busca ---------- */
let filtroBusca = 'todos';
async function telaBusca() {
  const termo = new URLSearchParams(location.hash.split('?')[1] || '').get('q') || '';
  const chips = [['todos','Todos'],['semsn','SN pendente'],['defeito','Com defeito'],['estoque','Fora de posição'],['conferir','Conferir em campo']];
  let resultado = [], posicoesAchadas = [];
  const limpo = termo.replace(/[,()*%\\]/g, ' ').trim();
  if (limpo || filtroBusca !== 'todos') {
    let qb = sb.from('vw_equipamentos').select('id,tag_rastreio,tipo_codigo,numero_serie,sn_pendente,fabricante,status_codigo,posicao_id,tag_local,posicao_descricao,sn_observacao,observacoes');
    if (limpo) qb = qb.or(['numero_serie','tag_rastreio','fabricante','tag_local','tag_consorcio','local_armazenamento'].map(c => `${c}.ilike.*${limpo}*`).join(','));
    if (filtroBusca === 'semsn') qb = qb.is('numero_serie', null);
    if (filtroBusca === 'defeito') qb = qb.in('status_codigo', DEFEITO);
    if (filtroBusca === 'estoque') qb = qb.is('posicao_id', null).neq('status_codigo', 'BAIXADO');
    if (filtroBusca === 'conferir') qb = qb.or('numero_serie.is.null,observacoes.ilike.CONFERIR*');
    resultado = await q(qb.order('tag_local', { ascending:true }).order('tag_rastreio', { ascending:true }).limit(300));
    if (limpo) {
      const pos = await carregarPosicoes();
      const t = limpo.toUpperCase();
      posicoesAchadas = pos.filter(p => (p.tag_local || '').toUpperCase().includes(t) || (p.tag_consorcio || '').toUpperCase().includes(t)).slice(0, 30);
    }
  }
  return moldura('busca', `
    <h1>Buscar</h1>
    <form class="busca" id="fbusca"><input name="q" value="${esc(termo)}" placeholder="SN, TAG, TAG CEDAE, posição ou local (ex.: B01-EAD1, XV-049, Tenda 1269)" autocomplete="off" enterkeyhint="search"><button class="bt pri">Buscar</button></form>
    <div class="chips">${chips.map(([k,l]) => `<button class="chip ${filtroBusca === k ? 'on' : ''}" data-chip="${k}">${l}</button>`).join('')}</div>
    ${posicoesAchadas.length ? `<h2>Posições (${posicoesAchadas.length})</h2><div class="lista">${posicoesAchadas.map(p => `<a class="li" href="#/f/${esc(p.galeria)}/${p.filtro_numero}"><div style="flex:1"><b class="mono">${esc(p.tag_local)}</b> · ${esc(p.descricao)}</div><span class="sub">${p.tipos_previstos.length - p.tipos_pendentes.length}/${p.tipos_previstos.length}</span></a>`).join('')}</div>` : ''}
    ${(limpo || filtroBusca !== 'todos') ? `<h2>Equipamentos (${resultado.length}${resultado.length === 300 ? '+' : ''})</h2>
      <div class="lista">${resultado.map(linhaEquip).join('') || '<div class="vazio">Nada encontrado.</div>'}</div>` : '<div class="sub" style="margin-top:14px">Digite um SN, uma TAG ou um local, ou escolha um filtro acima.</div>'}`);
}

/* ---------- estoque ---------- */
async function telaEstoque() {
  await carregarPosicoes();
  const eq = equipDaObra(await carregarEquip());
  const filtroLocal = new URLSearchParams(location.hash.split('?')[1] || '').get('local') || '';
  const todosFora = eq.filter(e => !e.posicao_id && e.status_codigo !== 'BAIXADO');
  const porLocal = {}; todosFora.forEach(e => { const k = e.local_armazenamento || '(local não informado)'; porLocal[k] = (porLocal[k] || 0) + 1; });
  const fora = todosFora.filter(e => !filtroLocal || (e.local_armazenamento || '(local não informado)') === filtroLocal);
  const porTipo = S.ref.tipos.map(t => [t, fora.filter(e => e.tipo_codigo === t.codigo)]).filter(([,l]) => l.length);
  return moldura('estoque', `
    <div class="linha"><h1>Estoque e peças fora de posição</h1><span class="esp"></span>${admin() ? '<button class="bt" data-importar-massa>Importar em massa</button><a class="bt" href="#/importar">📥 Importar planilha</a>' : ''}${pode() ? '<button class="bt pri" data-receber>+ Receber peça</button>' : ''}</div>
    <div class="sub">Peças recebidas e ainda não instaladas, retiradas ou em manutenção.</div>
    <div class="chips"><a class="chip ${!filtroLocal ? 'on' : ''}" href="#/estoque">Todos os locais (${todosFora.length})</a>${Object.entries(porLocal).sort().map(([k, n]) =>
      `<a class="chip ${filtroLocal === k ? 'on' : ''}" href="#/estoque?local=${encodeURIComponent(k)}">📍 ${esc(k)} (${n})</a>`).join('')}</div>
    ${porTipo.length ? porTipo.map(([t, l]) => `
      <details${l.length <= 5 ? ' open' : ''}>
        <summary class="nivel"><span class="seta">▸</span>${esc(t.nome)} · ${l.length} peça(s)</summary>
        <div class="lista">${l.map(linhaEquip).join('')}</div>
      </details>`).join('') : '<div class="lista" style="margin-top:14px"><div class="vazio">Nenhuma peça fora de posição.</div></div>'}`);
}
function abrirReceber() {
  const tipos = S.ref.tipos;
  modal('Receber peça', `<div data-erro></div>
    <div class="dupla">
      <div class="campo"><label>Tipo</label><select name="tipo">${tipos.map(t => `<option value="${t.codigo}">${esc(t.nome)}</option>`).join('')}</select></div>
      <div class="campo"><label>Fabricante</label><select name="fab">${S.ref.fabricantes.map(f => `<option value="${f.id}">${esc(f.nome)}</option>`).join('')}</select></div>
    </div>
    ${(S.ref.obras || []).length > 1 ? `<div class="campo"><label>Obra / centro de custo</label><select name="obra_id" required>
      ${S.ref.obras.map(o => `<option value="${o.id}" ${o.codigo === S.obraAtual?.codigo ? 'selected' : ''}>${esc(o.nome)}</option>`).join('')}
    </select></div>` : ''}
    <div class="campo"><label>Modelo</label><select name="modelo"></select></div>
    <div class="campo"><label>SN da placa</label>
      <div style="display:flex;gap:6px;align-items:center">
        <input class="sninput" name="sn" autocomplete="off" style="flex:1">
        <button type="button" class="bt" data-verificar-sn title="Conferir se este SN já está cadastrado">🔍</button>
      </div>
      <span class="dica" data-fmt></span>
      <div data-sncheck></div>
    </div>
    <label class="chk"><input type="checkbox" name="semsn"> Sem SN (placa caiu, ilegível ou não conferida)</label>
    <div data-semsn class="hide">
      <div class="campo"><label>Situação</label><select name="situacao">${Object.entries(SITUACAO_SN).map(([k,v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
      <div class="campo"><label>Motivo / observação (obrigatório)</label><input name="motivo"></div>
    </div>
    <div class="dupla">
      <div class="campo"><label>Data de recebimento</label><input type="date" name="data_recebimento" value="${hoje()}"></div>
      <div class="campo"><label>Nota fiscal</label><input name="nota_fiscal"></div>
      <div class="campo"><label>Fornecedor</label><input name="fornecedor"></div>
      <div class="campo"><label>Garantia até</label><input type="date" name="garantia_ate"></div>
    </div>
    ${campoLocal('local_armazenamento', 'Onde a peça fica guardada', 'Almoxarifado')}
    <div class="campo"><label>Observações</label><textarea name="observacoes" rows="2"></textarea></div>`,
    'Cadastrar', async (form, erro) => {
      const f = new FormData(form); const t = f.get('tipo'); const tp = tipos.find(x => x.codigo === t);
      const sn = (f.get('sn') || '').replace(/\s+/g, '').toUpperCase(); const semSn = f.get('semsn') === 'on';
      const n = s => (f.get(s) || '').trim() || null;
      const reg = { tipo_codigo: t, fabricante_id: f.get('fab'), modelo_id: n('modelo'), data_recebimento: n('data_recebimento'), nota_fiscal: n('nota_fiscal'),
                    fornecedor: n('fornecedor'), garantia_ate: n('garantia_ate'), observacoes: n('observacoes'), local_armazenamento: n('local_armazenamento'), obra_id: n('obra_id') };
      if (semSn) {
        if (!n('motivo')) return erro('Informe o motivo da falta do SN.');
        Object.assign(reg, { situacao_sn: f.get('situacao'), sn_observacao: n('motivo') });
      } else {
        if (!sn && tp.sn_obrigatorio) return erro(`Informe o SN ou marque "Sem SN".`);
        if (sn && tp.formato_sn && !(new RegExp(tp.formato_sn)).test(sn)) return erro(`SN "${sn}" fora do padrão (${tp.formato_sn_descricao}).`);
        if (sn) reg.numero_serie = sn;
      }
      const novo = await q(sb.from('equipamentos').insert(reg).select('id,tag_rastreio').single());
      invalidar(); toast(`Peça cadastrada: ${novo.tag_rastreio}`); return true;
    }, el => {
      const fmt = () => { const tp = tipos.find(x => x.codigo === el.querySelector('[name=tipo]').value);
        el.querySelector('[data-fmt]').textContent = tp.formato_sn_descricao ? 'Formato: ' + tp.formato_sn_descricao : '';
        const fab = S.ref.fabricantes.find(f => f.nome === FAB_PADRAO[tp.codigo]); if (fab) el.querySelector('[name=fab]').value = fab.id; mod(); };
      const mod = () => { el.querySelector('[name=modelo]').innerHTML = opcoesModelo(el.querySelector('[name=tipo]').value, el.querySelector('[name=fab]').value, null); };
      el.querySelector('[name=tipo]').addEventListener('change', fmt); el.querySelector('[name=fab]').addEventListener('change', mod); fmt();
      el.querySelector('[name=semsn]').addEventListener('change', ev => {
        el.querySelector('[data-semsn]').classList.toggle('hide', !ev.target.checked);
        el.querySelector('[name=sn]').disabled = ev.target.checked;
      });
      /* ---------- conferir SN já cadastrado ---------- */
      const alvo = el.querySelector('[data-sncheck]');
      const verificarSn = async () => {
        const sn = el.querySelector('[name=sn]').value.replace(/\s+/g, '').toUpperCase();
        if (!sn) { alvo.innerHTML = '<span class="dica">Digite o SN pra conferir.</span>'; return; }
        alvo.innerHTML = '<span class="dica">Procurando…</span>';
        let achados;
        try { achados = await q(sb.from('vw_equipamentos')
          .select('id,tag_rastreio,tipo_codigo,fabricante,status_codigo,posicao_id,tag_local,posicao_descricao,local_armazenamento')
          .eq('numero_serie', sn).limit(5)); }
        catch (e) { alvo.innerHTML = `<span class="dica" style="color:#b91c1c">Não deu pra conferir agora (${esc(e.message || 'sem conexão')}).</span>`; return; }
        if (!achados.length) { alvo.innerHTML = '<span class="dica" style="color:#15803d">Nenhuma peça com esse SN — pode cadastrar normalmente.</span>'; return; }
        alvo.innerHTML = `<div class="dica" style="color:#92400e;margin-bottom:4px">⚠ Já existe ${achados.length > 1 ? 'peças' : 'uma peça'} com esse SN:</div>
          <div class="lista">${achados.map(linhaEquip).join('')}</div>`;
      };
      el.querySelector('[data-verificar-sn]').addEventListener('click', verificarSn);
      el.querySelector('[name=sn]').addEventListener('blur', verificarSn);
      el.querySelector('[name=sn]').addEventListener('input', () => { alvo.innerHTML = ''; });
    });
}
