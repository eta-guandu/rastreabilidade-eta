/* telas-equipamento.js — Dossiê de um equipamento e suas ações (SN, status, dados, retirada). */

/* ---------- dossiê do equipamento ---------- */
async function telaEquip(id) {
  const [e, hist, aud, ocs, anx] = await Promise.all([
    q(sb.from('vw_equipamentos').select('*').eq('id', id).maybeSingle()),
    q(sb.from('vw_historico').select('*').eq('equipamento_id', id).order('data', { ascending:false })),
    q(sb.from('auditoria').select('em,usuario_id,acao,alterados,antes,depois').eq('tabela', 'equipamentos').eq('registro_id', id).order('em', { ascending:false }).limit(50)),
    q(sb.from('vw_ocorrencias').select('*').eq('equipamento_id', id).order('data_ocorrencia', { ascending:false })),
    q(sb.from('anexos').select('*').eq('equipamento_id', id).order('criado_em', { ascending:true })),
  ]);
  const urls = await urlsAnexos(anx);
  S.ocsAtual = ocs;
  if (!e) return moldura('busca', '<div class="vazio">Equipamento não encontrado.</div>');
  equipAtual = e;
  const tp = S.ref.tipos.find(t => t.codigo === e.tipo_codigo);
  const placa = Object.entries(e.dados_placa || {}).filter(([,v]) => v !== '' && v != null);
  const loc = e.posicao_id
    ? `<a href="#/f/${esc(e.galeria)}/${Number(String(e.filtro || '').replace(/\D/g,''))}">${esc(e.tag_local)}</a> · ${esc(e.posicao_descricao)}`
    : 'Fora de posição' + (e.local_armazenamento ? ` · 📍 ${esc(e.local_armazenamento)}` : ' <span class="tg">local não informado</span>');
  const campo = (l, v) => `<div><dt>${l}</dt><dd>${v}</dd></div>`;
  const alteracoes = aud.filter(a => a.acao === 'UPDATE');
  return moldura('busca', `
    <div class="trilha"><a href="#/">Painel</a>${e.galeria ? ` › <a href="#/g/${esc(e.galeria)}">Galeria ${esc(e.galeria)}</a> › <a href="#/f/${esc(e.galeria)}/${Number(String(e.filtro).replace(/\D/g,''))}">${esc(e.filtro)}</a>` : ' › <a href="#/estoque">Estoque</a>'} › ${esc(e.tag_rastreio)}</div>
    <div class="linha"><h1 class="mono">${esc(e.tag_rastreio)}</h1>${pill(e.status_codigo)}${e.demonstracao ? '<span class="tg info">demonstração</span>' : ''}</div>
    <div class="sub">${esc(tp?.nome)} · ${esc(e.fabricante)}${e.modelo ? ' · ' + esc(e.modelo) : ''}</div>
    ${pode() ? `<div class="linha" style="margin:14px 0">
      ${e.sn_pendente ? `<button class="bt pri peq" data-acao="sn">Informar SN</button>` : `<button class="bt peq" data-acao="sn">Corrigir SN</button>`}
      <button class="bt peq" data-acao="status">Alterar status</button>
      <button class="bt peq" data-acao="dados">Editar dados</button>
      ${e.posicao_id && e.instalacao_data_estimada ? `<button class="bt peq" data-acao="data">Informar data real de instalação</button>` : ''}
      ${e.posicao_id ? `<button class="bt peq per" data-acao="retirar">Retirar da posição</button>` : ''}
      ${admin() ? `<button class="bt peq per" data-acao="apagar" title="Só administrador — remove o cadastro de vez, sem passar por 'baixado'">🗑 Apagar cadastro</button>` : ''}
    </div>
    <div class="linha" style="margin:-4px 0 14px">
      <button class="bt pri peq" data-acao="ocorrencia">⚠ Registrar ocorrência</button>
      ${e.posicao_id ? `<button class="bt pri peq" data-acao="substituir">⇄ Substituir peça</button>` : ''}
      <button class="bt peq" data-acao="anexar">📷 Anexar foto / documento</button>
    </div>` : ''}
    <h2>Identificação</h2>
    <dl class="ficha" style="margin:0">
      ${campo('SN da placa', e.numero_serie ? `<span class="mono" style="font-size:17px">${esc(e.numero_serie)}</span>` : `<span class="tg warn">${esc(SITUACAO_SN[e.situacao_sn] || 'Pendente')}</span>`)}
      ${e.sn_observacao ? campo('Observação do SN', esc(e.sn_observacao)) : ''}
      ${campo('TAG de rastreio', `<span class="mono">${esc(e.tag_rastreio)}</span>`)}
      ${campo('Modelo', e.modelo ? esc(e.modelo) : '<span class="tg">a confirmar</span>')}
      ${campo('Localização atual', loc)}
      ${e.tag_consorcio ? campo('TAG CEDAE', esc(e.tag_consorcio)) : ''}
      ${e.instalado_em ? campo('Instalado desde', fmtD(e.instalado_em) + (e.instalacao_data_estimada ? ' <span class="tg warn">data estimada</span>' : '')) : ''}
      ${campo('Ocorrências', `${e.total_ocorrencias} (${e.ocorrencias_abertas} abertas)`)}
    </dl>
    <h2>Dados de placa e recebimento</h2>
    <dl class="ficha" style="margin:0">
      ${placa.map(([k,v]) => campo(esc(ROTULO_CAMPO[k] || k), esc(v))).join('')}
      ${campo('Ano de fabricação', esc(e.ano_fabricacao || '—'))}
      ${campo('Recebimento', fmtD(e.data_recebimento))}
      ${campo('Nota fiscal', esc(e.nota_fiscal || '—'))}
      ${campo('Fornecedor', esc(e.fornecedor || '—'))}
      ${campo('Garantia até', e.garantia_ate ? `${fmtD(e.garantia_ate)} ${e.em_garantia ? '<span class="tg ok">em garantia</span>' : '<span class="tg">vencida</span>'}` : '—')}
      ${e.observacoes ? campo('Observações', esc(e.observacoes)) : ''}
    </dl>
    <h2>Ocorrências (${ocs.length})</h2>
    ${ocs.length ? ocs.map(o => cardOcorrencia(o, anx.filter(a => a.ocorrencia_id === o.id), urls)).join('') : '<div class="lista"><div class="vazio">Nenhuma ocorrência registrada.</div></div>'}
    <h2>Fotos e documentos da peça (${anx.filter(a => !a.ocorrencia_id).length})</h2>
    ${galeriaAnexos(anx.filter(a => !a.ocorrencia_id), urls) || '<div class="sub">Nenhum anexo. Use "Anexar foto / documento" (ex.: foto da placa).</div>'}
    <h2>Histórico</h2>
    ${hist.length ? `<div class="tempo">${hist.map(h => {
      const [rot, cor] = EVENTO[h.evento] || [h.evento, '#64748b'];
      return `<div class="ev" style="--c:${cor}"><div class="q">${fmtDH(h.data)} · ${esc(rot)} · ${esc(h.responsavel || '')}</div>
        <div class="o">${esc(h.titulo)}</div>${h.detalhe ? `<div class="d">${esc(h.detalhe)}</div>` : ''}</div>`;
    }).join('')}</div>` : '<div class="lista"><div class="vazio">Sem movimentações ainda.</div></div>'}
    <h2>Alterações de cadastro</h2>
    ${alteracoes.length ? `<div class="lista">${alteracoes.map(a => `<div class="li"><div style="flex:1">
      <div class="sub">${fmtDH(a.em)} · ${esc(nomeUsuario(a.usuario_id))}</div>
      ${(a.alterados || []).map(c => `<div><b>${esc(CAMPO_AUD[c] || c)}</b>: ${esc(fmtVal(a.antes?.[c], c))} → <b>${esc(fmtVal(a.depois?.[c], c))}</b></div>`).join('')}
    </div></div>`).join('')}</div>` : '<div class="sub">Nenhuma alteração desde o cadastro.</div>'}
    <div class="sub" style="margin-top:8px">Cadastrado em ${fmtDH(e.criado_em)}.</div>`, e);
}
const CAMPO_AUD = {
  status_codigo:'Status', numero_serie:'SN', situacao_sn:'Situação do SN', sn_observacao:'Observação do SN',
  dados_placa:'Dados de placa', nota_fiscal:'Nota fiscal', fornecedor:'Fornecedor', garantia_ate:'Garantia até',
  data_recebimento:'Recebimento', ano_fabricacao:'Ano de fabricação', observacoes:'Observações',
  fabricante_id:'Fabricante', modelo_id:'Modelo', tipo_codigo:'Tipo', local_armazenamento:'Local de armazenamento'
};
function fmtVal(v, campo) {
  if (v == null || v === '') return '—';
  if (campo === 'status_codigo') return stInfo(v).nome;
  if (campo === 'situacao_sn') return v === 'INFORMADO' ? 'Informado' : (SITUACAO_SN[v] || v);
  if (campo === 'fabricante_id') return S.ref.fabricantes.find(f => f.id === v)?.nome || v;
  if (campo === 'garantia_ate' || campo === 'data_recebimento') return fmtD(v);
  if (typeof v === 'object') { const e = Object.entries(v); return e.length ? e.map(([k, x]) => `${ROTULO_CAMPO[k] || k}: ${x}`).join('; ') : '—'; }
  return String(v);
}

function acoesEquip(acao, e) {
  const tp = S.ref.tipos.find(t => t.codigo === e.tipo_codigo);
  if (acao === 'sn') {
    modal(e.sn_pendente ? 'Informar SN' : 'Corrigir SN', `
      ${e.sn_pendente ? '' : '<div class="info">A correção fica registrada no histórico de alterações (valor antigo, novo, quem e quando).</div>'}
      <div data-erro></div>
      <div class="campo"><label>SN da placa</label><input class="sninput" name="sn" value="${esc(e.numero_serie || '')}" required autocomplete="off"></div>
      ${tp.formato_sn_descricao ? `<div class="campo"><span class="dica">Formato: ${esc(tp.formato_sn_descricao)}</span></div>` : ''}
      <div class="campo"><label>Como o SN foi identificado / motivo</label><input name="obs" placeholder="Ex.: conferido no romaneio da Coester" ${e.sn_pendente ? '' : 'required'}></div>`,
      'Salvar', async (form, erro) => {
        const f = new FormData(form); const sn = f.get('sn').replace(/\s+/g, '').toUpperCase();
        if (tp.formato_sn && !(new RegExp(tp.formato_sn)).test(sn)) return erro(`SN "${sn}" fora do padrão (${tp.formato_sn_descricao}).`);
        const obs = f.get('obs').trim();
        const upd = { numero_serie: sn };
        if (obs) upd.sn_observacao = obs;
        await q(sb.from('equipamentos').update(upd).eq('id', e.id).select('id').single());
        invalidar(); toast('SN gravado.'); return true;
      });
  }
  if (acao === 'status') {
    const instalado = !!e.posicao_id;
    const ops = S.ref.status.filter(s => s.codigo !== e.status_codigo && (instalado ? s.exige_instalacao !== false : s.exige_instalacao !== true));
    modal('Alterar status', `
      <div class="info">${instalado ? 'A peça está instalada: só aparecem situações compatíveis. Para tirá-la da posição use "Retirar da posição".' : 'A peça está fora de posição: para colocá-la em operação, instale-a pela tela do filtro.'}</div>
      <div data-erro></div>
      <div class="campo"><label>Novo status</label><select name="status" required>${ops.map(s => `<option value="${s.codigo}">${esc(s.nome)}</option>`).join('')}</select></div>`,
      'Salvar', async (form, erro) => {
        const st = new FormData(form).get('status');
        if (st === 'BAIXADO' && !confirm('Baixar o equipamento é definitivo (sucata/devolução). Confirmar?')) return false;
        await q(sb.from('equipamentos').update({ status_codigo: st }).eq('id', e.id).select('id').single());
        invalidar(); toast('Status atualizado.'); return true;
      });
  }
  if (acao === 'dados') {
    const campos = (tp.campos_placa || []);
    const dp = e.dados_placa || {};
    modal('Editar dados', `<div data-erro></div>
      <div class="campo"><label>Modelo (${esc(e.fabricante)})</label><select name="modelo_id">${opcoesModelo(e.tipo_codigo, e.fabricante_id, e.modelo_id)}</select></div>
      <div class="dupla">${campos.map(c => `<div class="campo"><label>${esc(ROTULO_CAMPO[c] || c)}</label><input name="pl_${c}" value="${esc(dp[c] ?? '')}"></div>`).join('')}</div>
      <div class="dupla">
        <div class="campo"><label>Ano de fabricação</label><input name="ano_fabricacao" inputmode="numeric" value="${esc(e.ano_fabricacao || '')}"></div>
        <div class="campo"><label>Data de recebimento</label><input type="date" name="data_recebimento" value="${esc(e.data_recebimento || '')}"></div>
        <div class="campo"><label>Nota fiscal</label><input name="nota_fiscal" value="${esc(e.nota_fiscal || '')}"></div>
        <div class="campo"><label>Fornecedor</label><input name="fornecedor" value="${esc(e.fornecedor || '')}"></div>
        <div class="campo"><label>Garantia até</label><input type="date" name="garantia_ate" value="${esc(e.garantia_ate || '')}"></div>
      </div>
      ${e.posicao_id ? '' : campoLocal('local_armazenamento', 'Onde a peça está (fora de posição)', e.local_armazenamento || '')}
      <div class="campo"><label>Observações</label><textarea name="observacoes" rows="3">${esc(e.observacoes || '')}</textarea></div>`,
      'Salvar', async form => {
        const f = new FormData(form); const novo = { ...dp };
        for (const c of campos) { const v = (f.get('pl_' + c) || '').trim(); if (v) novo[c] = v; else delete novo[c]; }
        const n = s => (f.get(s) || '').trim() || null;
        await q(sb.from('equipamentos').update({
          dados_placa: novo, modelo_id: n('modelo_id'), ano_fabricacao: n('ano_fabricacao') ? Number(n('ano_fabricacao')) : null,
          data_recebimento: n('data_recebimento'), nota_fiscal: n('nota_fiscal'), fornecedor: n('fornecedor'),
          garantia_ate: n('garantia_ate'), observacoes: n('observacoes'),
          ...(e.posicao_id ? {} : { local_armazenamento: n('local_armazenamento') })
        }).eq('id', e.id).select('id').single());
        invalidar(); toast('Dados atualizados.'); return true;
      });
  }
  if (acao === 'data') {
    modal('Data real de instalação', `
      <div class="info">A data atual (${fmtD(e.instalado_em)}) é <b>estimada</b>. Ela pode ser corrigida <b>uma única vez</b>; depois fica travada como as demais. A correção fica registrada no histórico.</div>
      <div data-erro></div>
      <div class="campo"><label>Data real da instalação</label><input type="date" name="data" max="${hoje()}" required></div>
      <div class="campo"><label>De onde veio essa data</label><input name="fonte" required placeholder="Ex.: diário de obra de 15/08/2025, foto datada, NF de montagem"></div>`,
      'Gravar data real', async form => {
        const f = new FormData(form);
        if (!confirm('Confirma a data ' + fmtD(f.get('data')) + '? Depois de gravada ela não poderá mais ser alterada.')) return false;
        await q(sb.rpc('corrigir_data_instalacao', { p_equipamento_id: e.id, p_data: f.get('data') + 'T12:00:00-03:00', p_fonte: f.get('fonte').trim() }));
        invalidar(); toast('Data real de instalação gravada.'); return true;
      });
  }
  if (acao === 'retirar') {
    const ops = S.ref.status.filter(s => s.exige_instalacao !== true && s.codigo !== 'SUBSTITUIDO');
    modal('Retirar da posição', `
      <div class="info">A peça sai de <b>${esc(e.tag_local)}</b>. O período em que ela esteve instalada fica guardado no histórico.</div>
      <div data-erro></div>
      <div class="campo"><label>Motivo</label><input name="motivo" required placeholder="Ex.: instalada na posição errada / enviada para reparo"></div>
      <div class="dupla">
        <div class="campo"><label>Data</label><input type="date" name="data" value="${hoje()}" max="${hoje()}" required></div>
        <div class="campo"><label>Fica com o status</label><select name="status">${ops.map(s => `<option value="${s.codigo}" ${s.codigo === 'RETIRADO' ? 'selected' : ''}>${esc(s.nome)}</option>`).join('')}</select></div>
      </div>
      <div class="campo"><label>Responsável</label><input name="responsavel" value="${esc(S.perfil.nome)}" required></div>
      ${campoLocal('local', 'Para onde a peça vai')}`,
      'Retirar', async form => {
        const f = new FormData(form);
        await q(sb.rpc('retirar_equipamento', { p_equipamento_id: e.id, p_motivo: f.get('motivo').trim(),
          p_responsavel: f.get('responsavel').trim(), p_data: dataParaTs(f.get('data')), p_novo_status: f.get('status') }));
        await gravarLocal(e.id, (f.get('local') || '').trim());
        invalidar(); toast('Peça retirada da posição.'); return true;
      });
  }
  if (acao === 'apagar') {
    if (!admin()) return;
    const temHistorico = !!e.posicao_id || (e.total_ocorrencias || 0) > 0;
    const aviso = temHistorico
      ? `Atenção: ${esc(e.tag_rastreio)} tem histórico real (instalação e/ou ocorrência registrada). Apagar remove TUDO isso junto — instalações, ocorrências, anexos e substituições ligadas a essa peça. Não pode ser desfeito e não fica guardado em lugar nenhum depois.`
      : `${esc(e.tag_rastreio)} não tem instalação nem ocorrência registrada ainda. Apagar remove o cadastro por completo (e qualquer anexo ligado a ele). Não pode ser desfeito.`;
    modal('Apagar cadastro — ' + e.tag_rastreio, `
      <div class="info" style="border-color:#dc2626;background:#fef2f2">${aviso}</div>
      <div data-erro></div>
      <div class="campo"><label>Pra confirmar, digite a TAG (<span class="mono">${esc(e.tag_rastreio)}</span>)</label><input name="confirma" required autocomplete="off"></div>`,
      'Apagar definitivamente', async (form, erro) => {
        const f = new FormData(form);
        if (f.get('confirma').trim().toUpperCase() !== e.tag_rastreio.toUpperCase()) return erro('Digite exatamente a TAG pra confirmar.');
        const r = await q(sb.rpc('apagar_equipamento', { p_equipamento_id: e.id }));
        const partes = [];
        if (r.instalacoes) partes.push(r.instalacoes + ' instalação(ões)');
        if (r.ocorrencias) partes.push(r.ocorrencias + ' ocorrência(s)');
        if (r.anexos) partes.push(r.anexos + ' anexo(s)');
        if (r.substituicoes) partes.push(r.substituicoes + ' substituição(ões)');
        toast(`${r.tag_rastreio} apagado.` + (partes.length ? ' Também removeu: ' + partes.join(', ') + '.' : ''));
        location.hash = '#/estoque';
        return true;
      });
  }
}
