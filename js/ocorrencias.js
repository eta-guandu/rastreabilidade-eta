/* ocorrencias.js — Registro, encerramento e listagem de ocorrências. */

const GRAV = { BAIXA:'Baixa', MEDIA:'Média', ALTA:'Alta', CRITICA:'Crítica' };
function cardOcorrencia(o, anexosOc, urls, comAcoes = true, cabecalhoPeca = '') {
  const enc = o.situacao === 'ENCERRADA';
  return `<div class="oc ${enc ? 'encerrada' : ''}" style="--c:${enc ? '#16a34a' : (o.gravidade === 'CRITICA' || o.gravidade === 'ALTA' ? '#dc2626' : '#f59e0b')}">
    <div class="oc-cab"><span class="oc-cod">${esc(o.codigo_oc)}</span><span class="tg">${esc(o.tipo_nome)}</span>
      <span class="tg grav-${esc(o.gravidade)}">${esc(GRAV[o.gravidade] || o.gravidade)}</span>
      <span class="tg ${enc ? 'ok' : 'warn'}">${enc ? 'Encerrada' : (o.situacao === 'EM_ANDAMENTO' ? 'Em andamento' : 'Aberta')}</span>
      <span class="esp"></span><span class="sub">${o.data_a_confirmar ? '<span class="tg warn">data a confirmar</span>' : fmtDH(o.data_ocorrencia)} · ${esc(o.responsavel)}</span></div>
    ${cabecalhoPeca}<div class="oc-tit">${esc(o.titulo)}</div>
    <div class="oc-txt">${esc(o.descricao)}</div>
    ${o.tag_local ? `<div class="sub" style="margin-top:4px">Local na época: <b class="mono">${esc(o.tag_local)}</b> · ${esc(o.posicao_descricao || '')}</div>` : ''}
    ${enc ? `<div class="oc-acao"><b>Encerrada em ${fmtDH(o.encerrada_em)}:</b> ${esc(o.acao_tomada)}</div>` : ''}
    ${galeriaAnexos(anexosOc, urls)}
    ${comAcoes && pode() ? `<div class="linha" style="margin-top:8px"><button class="bt peq" data-oc-foto="${o.id}">📷 Anexar foto</button>
      ${o.data_a_confirmar ? `<button class="bt peq" data-oc-data="${o.id}">📅 Informar data</button>` : ''}
      ${enc ? '' : `<button class="bt peq" data-oc-encerrar="${o.id}">✓ Encerrar</button>`}</div>` : ''}
  </div>`;
}
function opcoesStatus(instalado, incluirManter, atual) {
  const ops = S.ref.status.filter(s => instalado ? s.exige_instalacao !== false : s.exige_instalacao !== true);
  return (incluirManter ? `<option value="">Manter (${esc(stInfo(atual).nome)})</option>` : '') + ops.filter(s => s.codigo !== atual || !incluirManter)
    .map(s => `<option value="${s.codigo}">${esc(s.nome)}</option>`).join('');
}
async function tiposOcorrencia() {
  if (!S.tiposOc) S.tiposOc = await q(sb.from('tipos_ocorrencia').select('*').order('ordem', { ascending:true }).order('nome', { ascending:true }));
  return S.tiposOc;
}

async function abrirOcorrencia(e) {
  const tipos = (await tiposOcorrencia()).filter(t => t.ativo);
  modal('Registrar ocorrência', `
    <div class="sub" style="margin-bottom:10px"><b class="mono">${esc(e.tag_rastreio)}</b> · ${esc(tipoNome(e.tipo_codigo))} · SN ${esc(e.numero_serie || 'pendente')}${e.tag_local ? ' · ' + esc(e.tag_local) : ''}</div>
    <div data-erro></div>
    <div class="dupla">
      <div class="campo"><label>Tipo</label><select name="tipo" required>${tipos.map(t => `<option value="${esc(t.codigo)}">${esc(t.nome)}</option>`).join('')}</select></div>
      <div class="campo"><label>Gravidade</label><select name="grav">${Object.entries(GRAV).map(([k,v]) => `<option value="${k}" ${k === 'MEDIA' ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <div class="campo"><label>Data</label><input type="date" name="data" value="${hoje()}" max="${hoje()}" required></div>
      <div class="campo"><label>Responsável</label><input name="resp" value="${esc(S.perfil.nome)}" required></div>
    </div>
    <div class="campo"><label>Título (resumo)</label><input name="titulo" required maxlength="120" placeholder="Ex.: Água no compartimento do motor"></div>
    <div class="campo"><label>Descrição</label><textarea name="desc" rows="4" required placeholder="O que foi encontrado, onde, condições (chuva, nível da galeria…)"></textarea></div>
    <div class="campo"><label>Situação da peça depois da ocorrência</label><select name="status">${opcoesStatus(!!e.posicao_id, true, e.status_codigo)}</select></div>
    ${campoFotos()}`,
    'Registrar', async form => {
      const f = new FormData(form);
      const id = await q(sb.rpc('registrar_ocorrencia', { p_equipamento_id: e.id, p_categoria: f.get('tipo'), p_gravidade: f.get('grav'),
        p_titulo: f.get('titulo').trim(), p_descricao: f.get('desc').trim(), p_responsavel: f.get('resp').trim(),
        p_data: dataParaTs(f.get('data')), p_novo_status: f.get('status') || null }));
      const r = await enviarAnexos([...form.querySelector('[name=fotos]').files], { equipamento_id: e.id, ocorrencia_id: id }, 'FOTO');
      invalidar(); toast('Ocorrência registrada' + avisoFotos(r, 'A ocorrência foi registrada') + '.'); return true;
    }, ligarPrevia);
}
function abrirEncerrar(o) {
  const e = equipAtual;
  modal('Encerrar ' + o.codigo_oc, `<div class="sub" style="margin-bottom:10px">${esc(o.tipo_nome)} · ${esc(o.titulo)}</div><div data-erro></div>
    <div class="campo"><label>Ação tomada / solução</label><textarea name="acao" rows="3" required placeholder="Ex.: motor secado, isolação medida e aprovada, peça recolocada em operação"></textarea></div>
    <div class="dupla"><div class="campo"><label>Data do encerramento</label><input type="date" name="data" value="${hoje()}" max="${hoje()}" required></div>
      <div class="campo"><label>Situação da peça</label><select name="status">${opcoesStatus(!!e.posicao_id, true, e.status_codigo)}</select></div></div>
    ${campoFotos('Fotos do serviço (opcional)')}`,
    'Encerrar ocorrência', async form => {
      const f = new FormData(form);
      await q(sb.rpc('encerrar_ocorrencia', { p_ocorrencia_id: o.id, p_acao_tomada: f.get('acao').trim(), p_data: dataParaTs(f.get('data')), p_novo_status: f.get('status') || null }));
      const r = await enviarAnexos([...form.querySelector('[name=fotos]').files], { equipamento_id: e.id, ocorrencia_id: o.id }, 'FOTO', 'Encerramento');
      invalidar(); toast('Ocorrência encerrada' + avisoFotos(r, 'A ocorrência foi encerrada') + '.'); return true;
    }, ligarPrevia);
}
function abrirDataOcorrencia(o) {
  modal('Data de ' + o.codigo_oc, `<div class="info">A data desta ocorrência está <b>a confirmar</b>. Ela pode ser informada <b>uma única vez</b>; depois fica travada. A fonte fica registrada na descrição.</div>
    <div data-erro></div>
    <div class="campo"><label>Data da ocorrência</label><input type="date" name="data" max="${hoje()}" required></div>
    <div class="campo"><label>De onde veio essa data</label><input name="fonte" required placeholder="Ex.: boletim da Defesa Civil, diário de obra, foto datada"></div>`,
    'Gravar data', async form => {
      const f = new FormData(form);
      if (!confirm('Confirma a data ' + fmtD(f.get('data')) + '? Depois de gravada ela não poderá mais ser alterada.')) return false;
      await q(sb.rpc('confirmar_data_ocorrencia', { p_ocorrencia_id: o.id, p_data: f.get('data') + 'T12:00:00-03:00', p_fonte: f.get('fonte').trim() }));
      invalidar(); toast('Data da ocorrência gravada.'); return true;
    });
}
function abrirAnexar(e, ocorrenciaId) {
  modal(ocorrenciaId ? 'Anexar foto à ocorrência' : 'Anexar foto / documento', `<div data-erro></div>
    ${ocorrenciaId ? '' : `<div class="campo"><label>Tipo de anexo</label><select name="cat">${Object.entries(ROT_ANEXO).map(([k,v]) => `<option value="${k}" ${k === 'FOTO_PLACA' ? 'selected' : ''}>${v}</option>`).join('')}</select></div>`}
    <div class="campo"><label>Descrição (opcional)</label><input name="desc" maxlength="120" placeholder="Ex.: placa do atuador, vista lateral"></div>
    ${campoFotos('Arquivos')}`,
    'Enviar', async (form, erro) => {
      const f = new FormData(form); const arqs = [...form.querySelector('[name=fotos]').files];
      if (!arqs.length) return erro('Escolha pelo menos uma foto ou documento.');
      const r = await enviarAnexos(arqs, { equipamento_id: e.id, ...(ocorrenciaId ? { ocorrencia_id: ocorrenciaId } : {}) }, ocorrenciaId ? 'FOTO' : f.get('cat'), f.get('desc').trim());
      if (!r.ok) return erro('Nenhum arquivo foi enviado:\n' + r.falhas.join('\n'));
      toast(`${r.ok} arquivo(s) anexado(s).` + (r.falhas.length ? ` ${r.falhas.length} falharam.` : ''));
      if (r.falhas.length) alert('Não enviados:\n' + r.falhas.join('\n'));
      return true;
    }, ligarPrevia);
}
async function abrirSubstituir(e) {
  await carregarPosicoes();
  const eq = equipDaObra(await carregarEquip());
  const est = eq.filter(x => x.tipo_codigo === e.tipo_codigo && !x.posicao_id && !['BAIXADO','EM_MANUTENCAO','AGUARDANDO_MANUTENCAO','COM_DEFEITO'].includes(x.status_codigo));
  const tp = S.ref.tipos.find(t => t.codigo === e.tipo_codigo);
  const ocsAbertas = (S.ocsAtual || []);
  const saida = S.ref.status.filter(s => s.exige_instalacao !== true);
  modal('Substituir ' + e.tag_rastreio, `
    <div class="info">A peça atual sai de <b>${esc(e.tag_local)}</b> e a nova entra no lugar, numa única operação. A peça antiga mantém todo o histórico e fica ligada à nova.</div>
    <div data-erro></div>
    <fieldset class="pc"><legend>Peça nova (${esc(tp.nome)})</legend>
      ${est.length ? `<div class="seg"><label><input type="radio" name="modo" value="nova" checked><span>Nova peça</span></label><label><input type="radio" name="modo" value="estoque"><span>Do estoque (${est.length})</span></label></div>` : '<input type="hidden" name="modo" value="nova">'}
      <div data-painel="nova">
        <div class="dupla"><div class="campo"><label>Fabricante</label><select name="fab">${S.ref.fabricantes.map(f => `<option value="${f.id}" ${f.nome === e.fabricante ? 'selected' : ''}>${esc(f.nome)}</option>`).join('')}</select></div>
          <div class="campo"><label>SN da placa</label><input class="sninput" name="sn" autocomplete="off" ${tp.formato_sn === '^[0-9]{5}$' ? 'inputmode="numeric" maxlength="5"' : ''}></div></div>
        ${tp.formato_sn_descricao ? `<div class="campo" style="margin-top:-8px"><span class="dica">Formato: ${esc(tp.formato_sn_descricao)}</span></div>` : ''}
        <label class="chk"><input type="checkbox" name="semsn"> Sem SN (placa caiu, ilegível ou não conferida)</label>
        <div data-semsn class="hide"><div class="campo"><label>Motivo da falta do SN</label><input name="motivosn"></div></div>
      </div>
      ${est.length ? `<div data-painel="estoque" class="hide"><div class="campo"><label>Peça em estoque</label><select name="estoque"><option value="">Selecione…</option>${est.map(x => `<option value="${x.id}">${esc(x.tag_rastreio)} · SN ${esc(x.numero_serie || 'pendente')} · ${esc(x.fabricante)}</option>`).join('')}</select></div></div>` : ''}
    </fieldset>
    <div class="campo"><label>Motivo da substituição</label><input name="motivo" required placeholder="Ex.: entrada de água no motor"></div>
    ${ocsAbertas.length ? `<div class="campo"><label>Ligar à ocorrência</label><select name="oc"><option value="">Nenhuma</option>${ocsAbertas.map((o, i) => `<option value="${o.id}" ${i === 0 && o.situacao !== 'ENCERRADA' ? 'selected' : ''}>${esc(o.codigo_oc)} · ${esc(o.tipo_nome)} · ${esc(o.titulo)}</option>`).join('')}</select></div>` : ''}
    <div class="dupla">
      <div class="campo"><label>Data</label><input type="date" name="data" value="${hoje()}" max="${hoje()}" required></div>
      <div class="campo"><label>Responsável</label><input name="resp" value="${esc(S.perfil.nome)}" required></div>
      <div class="campo"><label>A peça retirada fica</label><select name="stSai">${saida.map(s => `<option value="${s.codigo}" ${s.codigo === 'SUBSTITUIDO' ? 'selected' : ''}>${esc(s.nome)}</option>`).join('')}</select></div>
      <div class="campo"><label>A peça nova entra</label><select name="stEntra"><option value="EM_OPERACAO">Em operação</option><option value="INSTALADO_NAO_COMISSIONADO">Instalado — não comissionado</option></select></div>
    </div>
    ${campoLocal('local', 'Para onde vai a peça retirada', /COESTER/i.test(e.fabricante) ? '' : '')}
    <div class="campo"><label>Observações (opcional)</label><textarea name="obs" rows="2"></textarea></div>
    ${campoFotos()}`,
    'Substituir', async (form, erro) => {
      const f = new FormData(form); let novo;
      if (f.get('modo') === 'estoque') { if (!f.get('estoque')) return erro('Escolha a peça do estoque.'); novo = { equipamento_id: f.get('estoque') }; }
      else {
        novo = { fabricante_id: f.get('fab') };
        if (f.get('semsn') === 'on') { if (!(f.get('motivosn') || '').trim()) return erro('Informe o motivo da falta do SN.'); Object.assign(novo, { situacao_sn: 'SEM_PLACA', sn_observacao: f.get('motivosn').trim() }); }
        else { const sn = (f.get('sn') || '').replace(/\s+/g, '').toUpperCase();
          if (!sn) return erro('Informe o SN da peça nova ou marque "Sem SN".');
          if (tp.formato_sn && !(new RegExp(tp.formato_sn)).test(sn)) return erro(`SN "${sn}" fora do padrão (${tp.formato_sn_descricao}).`);
          novo.numero_serie = sn; }
      }
      if (!confirm(`Confirma a substituição de ${e.tag_rastreio} em ${e.tag_local}? Ela não pode ser desfeita (fica no histórico).`)) return false;
      const r1 = await q(sb.rpc('substituir_peca', { p_equipamento_antigo_id: e.id, p_novo: novo, p_motivo: f.get('motivo').trim(), p_responsavel: f.get('resp').trim(),
        p_data: dataParaTs(f.get('data')), p_status_retirado: f.get('stSai'), p_status_novo: f.get('stEntra'), p_ocorrencia_id: f.get('oc') || null, p_observacoes: (f.get('obs') || '').trim() || null }));
      await gravarLocal(e.id, (f.get('local') || '').trim());
      const r = await enviarAnexos([...form.querySelector('[name=fotos]').files], { equipamento_id: e.id, substituicao_id: r1.substituicao_id }, 'FOTO', 'Substituição');
      invalidar(); toast(`Substituída. Peça nova: ${r1.tag_rastreio}` + avisoFotos(r, 'A substituição foi registrada') + '.'); return true;
    }, el => {
      ligarPrevia(el);
      el.addEventListener('change', ev => {
        if (ev.target.name === 'modo') el.querySelectorAll('[data-painel]').forEach(d => d.classList.toggle('hide', d.dataset.painel !== ev.target.value));
        if (ev.target.name === 'semsn') { el.querySelector('[data-semsn]').classList.toggle('hide', !ev.target.checked); el.querySelector('[name=sn]').disabled = ev.target.checked; }
      });
    });
}

/* ---------- tela de ocorrências ---------- */
async function telaOcorrencias() {
  const u = new URLSearchParams(location.hash.split('?')[1] || '');
  const sit = u.get('sit') || 'abertas', g = u.get('g') || '', tipo = u.get('tipo') || '';
  let qb = sb.from('vw_ocorrencias').select('*');
  if (sit === 'abertas') qb = qb.neq('situacao', 'ENCERRADA'); else if (sit === 'encerradas') qb = qb.eq('situacao', 'ENCERRADA');
  if (g) qb = qb.eq('galeria', g); if (tipo) qb = qb.eq('categoria', tipo);
  const [listaTudo, tipos] = await Promise.all([q(qb.order('data_ocorrencia', { ascending:false }).limit(300)), tiposOcorrencia()]);
  const pos = await carregarPosicoes(); const galerias = [...new Set(pos.filter(p => p.galeria).map(p => p.galeria))];
  const lista = ocsDaObra(listaTudo); // peça em estoque (sem galeria) só aparece na obra dona do estoque (ou em todas, se sem dono definido)
  const link = (k, v) => { const x = new URLSearchParams({ sit, g, tipo }); x.set(k, v); [...x.keys()].forEach(c => { if (!x.get(c)) x.delete(c); }); return '#/ocorrencias?' + x; };
  return moldura('ocorrencias', `
    <h1>Ocorrências</h1><div class="sub">Para registrar uma ocorrência, abra a peça (pelos Filtros ou pela Busca) e use <b>Registrar ocorrência</b>.</div>
    <div class="chips">${[['abertas','Abertas'],['encerradas','Encerradas'],['todas','Todas']].map(([k,l]) => `<a class="chip ${sit === k ? 'on' : ''}" href="${link('sit', k)}">${l}</a>`).join('')}</div>
    <div class="filtros-rel" style="margin-top:0">
      <div class="campo"><label>Galeria</label><select data-ocf="g"><option value="">Todas</option>${galerias.map(x => `<option ${x === g ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div>
      <div class="campo"><label>Tipo</label><select data-ocf="tipo"><option value="">Todos</option>${tipos.map(t => `<option value="${esc(t.codigo)}" ${t.codigo === tipo ? 'selected' : ''}>${esc(t.nome)}</option>`).join('')}</select></div>
    </div>
    <div class="sub" style="margin-bottom:8px">${lista.length} ocorrência(s)</div>
    ${lista.map(o => `<a href="#/e/${o.equipamento_id}" style="color:inherit;display:block">${cardOcorrencia(o, [], {}, false,
      `<div class="sub" style="margin-top:4px"><b class="mono">${esc(o.tag_rastreio)}</b> · ${esc(tipoNome(o.equipamento_tipo))} · SN ${esc(o.numero_serie || 'pendente')}${o.anexos > 0 ? ` · 📷 ${o.anexos}` : ''}</div>`)}</a>`).join('')
      || '<div class="lista"><div class="vazio">Nenhuma ocorrência com esses filtros.</div></div>'}`);
}
