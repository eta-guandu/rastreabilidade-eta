/* documentacao.js — Sinalização de documentação técnica de qualidade (FD/Databook) por peça.
   Não guarda arquivo nenhum aqui (o documento em si vai pro SharePoint) — é só um
   controle de quem já entregou, pra saber quem cobrar. Ver DOC_TECNICO_POR_TIPO em
   config.js pra saber qual documento é esperado de cada tipo de peça.

   Status por peça (doc_tecnico_status): pendente / parcial (recebido mas incompleto,
   ver doc_tecnico_obs) / recebido.
   Nota fixa + data da última cobrança por fabricante+documento: tabela doc_tecnico_notas
   (não é por peça — é o "o que falta, de modo geral, desse fabricante pra esse documento"). */

let filtroDoc = { status:'pendente', doc:'', fab:'', sharepoint:'', busca:'' };
let selecaoDoc = new Set();

const ROTULO_STATUS_DOC = { pendente:'Pendente', parcial:'Parcial', recebido:'Recebido' };
const TAG_STATUS_DOC = { pendente:'bad', parcial:'warn', recebido:'ok' };
const COR_STATUS_DOC = { pendente:'#dc2626', parcial:'#d97706', recebido:'#16a34a' };

async function telaDocumentacao() {
  await carregarPosicoes();
  const eqTudo = equipDaObra(await carregarEquip());
  const alvo = eqTudo.filter(e => DOC_TECNICO_POR_TIPO[e.tipo_codigo]);
  const fabricantes = [...new Set(alvo.map(e => e.fabricante))].sort();
  const notas = await carregarDocNotas();

  let lista = alvo;
  if (filtroDoc.status) lista = lista.filter(e => (e.doc_tecnico_status || 'pendente') === filtroDoc.status);
  if (filtroDoc.doc) lista = lista.filter(e => DOC_TECNICO_POR_TIPO[e.tipo_codigo] === filtroDoc.doc);
  if (filtroDoc.fab) lista = lista.filter(e => e.fabricante === filtroDoc.fab);
  if (filtroDoc.sharepoint === 'falta') lista = lista.filter(e => (e.doc_tecnico_status || 'pendente') !== 'pendente' && !e.doc_tecnico_sharepoint_em);
  if (filtroDoc.sharepoint === 'feito') lista = lista.filter(e => !!e.doc_tecnico_sharepoint_em);

  // tira da seleção qualquer peça que saiu da lista visível com o filtro atual
  const idsVisiveis = new Set(lista.map(e => e.id));
  [...selecaoDoc].forEach(id => { if (!idsVisiveis.has(id)) selecaoDoc.delete(id); });
  const todosSelecionados = lista.length > 0 && lista.every(e => selecaoDoc.has(e.id));

  // agrupa por fabricante + documento-alvo (hoje é sempre 1 documento por fabricante,
  // mas separa mesmo assim pra não quebrar se um fabricante passar a fornecer os dois)
  const porGrupo = {};
  lista.forEach(e => {
    const doc = DOC_TECNICO_POR_TIPO[e.tipo_codigo];
    const chave = e.fabricante + '||' + doc;
    (porGrupo[chave] ||= { fabricante:e.fabricante, doc, itens:[] }).itens.push(e);
  });
  const totalPendentes = alvo.filter(e => (e.doc_tecnico_status || 'pendente') === 'pendente').length;
  const totalParciais = alvo.filter(e => e.doc_tecnico_status === 'parcial').length;
  const totalFaltaSharepoint = alvo.filter(e => (e.doc_tecnico_status || 'pendente') !== 'pendente' && !e.doc_tecnico_sharepoint_em).length;

  return moldura('documentacao', `
    <div class="linha"><h1>Documentação técnica</h1><span class="esp"></span>
      ${pode() && selecaoDoc.size ? `<button class="bt" data-doc-sharepoint-lote>📁 Marcar no SharePoint (${selecaoDoc.size})</button>` : ''}
      ${pode() && selecaoDoc.size ? `<button class="bt pri" data-doc-marcar>Marcar status (${selecaoDoc.size})</button>` : ''}
    </div>
    <div class="sub">FD (Ficha de Dados) para atuadores e redutores · Databook para válvulas. O arquivo em si fica no SharePoint — aqui é só o controle de quem já entregou e de quem já foi lançado lá. ${totalPendentes} pendente(s), ${totalParciais} parcial(is) e ${totalFaltaSharepoint} recebida(s)/parcial(is) ainda sem lançar no SharePoint.</div>
    <div class="chips">
      <button class="chip ${filtroDoc.status === 'pendente' ? 'on' : ''}" data-doc-chip="status|pendente">Pendentes</button>
      <button class="chip ${filtroDoc.status === 'parcial' ? 'on' : ''}" data-doc-chip="status|parcial">Parciais</button>
      <button class="chip ${filtroDoc.status === 'recebido' ? 'on' : ''}" data-doc-chip="status|recebido">Recebidos</button>
      <button class="chip ${filtroDoc.status === '' ? 'on' : ''}" data-doc-chip="status|">Todos</button>
    </div>
    <div class="chips">
      <button class="chip ${filtroDoc.doc === '' ? 'on' : ''}" data-doc-chip="doc|">Todos os documentos</button>
      <button class="chip ${filtroDoc.doc === 'FD' ? 'on' : ''}" data-doc-chip="doc|FD">FD</button>
      <button class="chip ${filtroDoc.doc === 'DATABOOK' ? 'on' : ''}" data-doc-chip="doc|DATABOOK">Databook</button>
    </div>
    <div class="chips">
      <button class="chip ${filtroDoc.fab === '' ? 'on' : ''}" data-doc-chip="fab|">Todos os fabricantes</button>
      ${fabricantes.map(f => `<button class="chip ${filtroDoc.fab === f ? 'on' : ''}" data-doc-chip="fab|${esc(f)}">${esc(f)}</button>`).join('')}
    </div>
    <div class="chips">
      <button class="chip ${filtroDoc.sharepoint === '' ? 'on' : ''}" data-doc-chip="sharepoint|">SharePoint: todos</button>
      <button class="chip ${filtroDoc.sharepoint === 'falta' ? 'on' : ''}" data-doc-chip="sharepoint|falta">Falta subir no SharePoint</button>
      <button class="chip ${filtroDoc.sharepoint === 'feito' ? 'on' : ''}" data-doc-chip="sharepoint|feito">Já no SharePoint</button>
    </div>
    <div class="campo" style="margin-top:10px;max-width:360px">
      <input type="search" data-doc-busca value="${esc(filtroDoc.busca)}" placeholder="⌕ Buscar por tag, SN ou posição…">
    </div>
    ${pode() && lista.length ? `<label class="chk" style="margin-top:10px"><input type="checkbox" data-doc-sel-todos ${todosSelecionados ? 'checked' : ''}> Selecionar todas as peças visíveis (${lista.length})</label>` : ''}
    <div data-doc-grupos>
    ${lista.length ? Object.keys(porGrupo).sort().map(chave => {
      const grp = porGrupo[chave];
      const pend = grp.itens.filter(e => (e.doc_tecnico_status || 'pendente') !== 'recebido');
      const nota = notas[chave];
      return `<div class="grupo-doc" data-grupo-doc style="margin-top:18px">
        <div class="linha" style="align-items:flex-start"><h2 style="margin:0">${esc(grp.fabricante)} · ${esc(DOC_TECNICO_NOME[grp.doc])} · ${grp.itens.length} peça(s)</h2><span class="esp"></span>
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end">
          ${pode() ? `<button class="bt peq" data-doc-nota="${esc(grp.fabricante)}|${esc(grp.doc)}">${nota?.nota ? 'Editar nota' : 'Anotar o que falta'}</button>` : ''}
          ${pend.length && pode() ? `<button class="bt peq" data-doc-cobranca="${esc(grp.fabricante)}|${esc(grp.doc)}">Gerar cobrança (${pend.length} pendente${pend.length > 1 ? 's' : ''})</button>` : ''}
        </div></div>
        ${nota?.nota || nota?.ultima_cobranca_em ? `<div class="sub" style="background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:8px 10px;margin-bottom:8px">
          ${nota?.nota ? esc(nota.nota) : '<i>Sem nota registrada.</i>'}
          ${nota?.ultima_cobranca_em ? `<br>Última cobrança enviada: ${fmtD(nota.ultima_cobranca_em)}` : ''}
        </div>` : ''}
        <div class="lista">${grp.itens.map(linhaDoc).join('')}</div>
      </div>`;
    }).join('') : '<div class="lista" style="margin-top:14px"><div class="vazio">Nenhuma peça encontrada com esse filtro.</div></div>'}
    <div class="vazio hide" data-doc-busca-vazio style="margin-top:14px">Nenhuma peça encontrada pra essa busca.</div>
    </div>
  `);
}

function linhaDoc(e) {
  const doc = DOC_TECNICO_POR_TIPO[e.tipo_codigo];
  const status = e.doc_tecnico_status || 'pendente';
  const marcado = `<span class="tg ${TAG_STATUS_DOC[status]}">${ROTULO_STATUS_DOC[status]}${e.doc_tecnico_recebido_em ? ' ' + fmtD(e.doc_tecnico_recebido_em) : ''}</span>`;
  const sp = e.doc_tecnico_sharepoint_em;
  const tagSp = pode()
    ? `<button type="button" class="tg ${sp ? 'ok' : 'warn'}" style="cursor:pointer;border:none" data-doc-sharepoint="${e.id}" title="${sp ? 'Lançado no SharePoint em ' + fmtD(sp) + ' — clique pra desmarcar' : 'Clique quando esse documento já estiver lançado no SharePoint'}">📁 ${sp ? fmtD(sp) : 'lançar'}</button>`
    : (sp ? `<span class="tg ok">📁 ${fmtD(sp)}</span>` : (status !== 'pendente' ? '<span class="tg warn">📁 falta subir</span>' : ''));
  const busca = [e.tag_rastreio, e.numero_serie, e.tag_local, e.fabricante].filter(Boolean).join(' ').toLowerCase();
  return `<label class="li" data-busca="${esc(busca)}">
    ${pode() ? `<input type="checkbox" data-doc-check value="${e.id}" ${selecaoDoc.has(e.id) ? 'checked' : ''}>` : ''}
    <div style="min-width:0;flex:1">
      <div><b class="mono">${esc(e.tag_rastreio)}</b> · ${esc(tipoNome(e.tipo_codigo))} · <span class="tg">${esc(DOC_TECNICO_NOME[doc])}</span></div>
      <div class="sub">SN ${e.numero_serie ? `<b class="mono">${esc(e.numero_serie)}</b>` : '<span class="tg warn">pendente</span>'} · ${e.tag_local ? esc(e.tag_local) : 'Fora de posição'}${e.doc_tecnico_obs ? ' · ' + esc(e.doc_tecnico_obs) : ''}</div>
    </div>${marcado}${tagSp}
  </label>`;
}

/* ---------- nota fixa + data de cobrança por fabricante/documento ---------- */
async function carregarDocNotas() {
  const linhas = await q(sb.from('doc_tecnico_notas').select('fabricante,doc_tipo,nota,ultima_cobranca_em'));
  const porChave = {};
  linhas.forEach(n => { porChave[n.fabricante + '||' + n.doc_tipo] = n; });
  return porChave;
}

function abrirNotaDoc(fabricante, docTipo, notaAtual) {
  modal(`Nota — ${fabricante} · ${DOC_TECNICO_NOME[docTipo]}`, `<div data-erro></div>
    <div class="info">Nota fixa, não é por peça — é o resumo do que falta desse fabricante pra esse documento (ex.: "falta matéria-prima, desenho e certificado de tinta"). Some pra todas as peças desse grupo.</div>
    <div class="campo"><label>Nota</label><textarea name="nota" rows="4">${esc(notaAtual || '')}</textarea></div>`,
    'Salvar', async form => {
      const nota = new FormData(form).get('nota').trim();
      await q(sb.from('doc_tecnico_notas').upsert({ fabricante, doc_tipo:docTipo, nota: nota || null, atualizado_em: new Date().toISOString() }, { onConflict:'fabricante,doc_tipo' }).select('id'));
      toast('Nota salva.');
      return true;
    });
}

/* ---------- marcar status (lote) ---------- */
function abrirMarcarDocTecnico(ids) {
  modal(`Marcar status (${ids.length} peça${ids.length > 1 ? 's' : ''})`, `<div data-erro></div>
    <div class="campo"><label>Status</label>
      <select name="status" required>
        <option value="pendente">Pendente</option>
        <option value="parcial" selected>Parcial (recebido, mas incompleto)</option>
        <option value="recebido">Recebido</option>
      </select>
    </div>
    <div class="campo"><label>Observação (opcional, some na peça)</label><textarea name="obs" rows="3" placeholder="Ex.: FD recebida, mas falta matéria-prima, desenho e certificado de tinta."></textarea></div>`,
    'Salvar', async form => {
      const f = new FormData(form);
      await marcarDocTecnico(ids, f.get('status'), f.get('obs').trim());
      return true;
    });
}

async function marcarDocTecnico(ids, status, obs) {
  if (!ids.length) return;
  await q(sb.from('equipamentos').update({
    doc_tecnico_status: status,
    doc_tecnico_recebido_em: status === 'pendente' ? null : hoje(),
    doc_tecnico_obs: obs || null,
  }).in('id', ids).select('id'));
  selecaoDoc.clear(); invalidar();
  toast(`${ids.length} peça(s) marcada(s) como ${ROTULO_STATUS_DOC[status].toLowerCase()}.`);
  rotear();
}

/* ---------- lançado no SharePoint (independente do status de recebimento) ---------- */
async function alternarSharepoint(id) {
  const eqTudo = equipDaObra(await carregarEquip());
  const e = eqTudo.find(x => x.id === id);
  const novo = e?.doc_tecnico_sharepoint_em ? null : hoje();
  await q(sb.from('equipamentos').update({ doc_tecnico_sharepoint_em: novo }).eq('id', id).select('id'));
  invalidar();
  toast(novo ? 'Marcado como lançado no SharePoint.' : 'Desmarcado.');
  rotear();
}

async function marcarSharepoint(ids) {
  if (!ids.length) return;
  await q(sb.from('equipamentos').update({ doc_tecnico_sharepoint_em: hoje() }).in('id', ids).select('id'));
  selecaoDoc.clear(); invalidar();
  toast(`${ids.length} peça(s) marcada(s) como lançada(s) no SharePoint.`);
  rotear();
}

/* ---------- cobrança ---------- */
function abrirCobranca(fabricante, docTipo, pendentes) {
  const linhasPlano = pendentes.map(e => `- ${e.tag_rastreio} · SN ${e.numero_serie || 'pendente'} · ${DOC_TECNICO_NOME[DOC_TECNICO_POR_TIPO[e.tipo_codigo]]}`).join('\n');
  const textoPlano = `Olá, ${fabricante}!\n\nSeguem as peças entregues cujo documento de qualidade ainda está pendente ou incompleto. Pode nos encaminhar o quanto antes?\n\n${linhasPlano}\n\nObrigado!`;
  const td = 'padding:4px 10px;border:1px solid #ccc';
  const linhasHtml = pendentes.map(e => `<tr><td style="${td}">${esc(e.tag_rastreio)}</td><td style="${td}">${esc(e.numero_serie || 'pendente')}</td><td style="${td}">${esc(DOC_TECNICO_NOME[DOC_TECNICO_POR_TIPO[e.tipo_codigo]])}</td></tr>`).join('');
  const tabelaHtml = `<table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:13px">
    <tr style="background:#f1f5f9"><th style="${td};text-align:left">TAG</th><th style="${td};text-align:left">SN</th><th style="${td};text-align:left">Documento</th></tr>
    ${linhasHtml}</table>`;
  const textoHtml = `<p>Olá, ${esc(fabricante)}!</p><p>Seguem as peças entregues cujo documento de qualidade ainda está pendente ou incompleto. Pode nos encaminhar o quanto antes?</p>${tabelaHtml}<p>Obrigado!</p>`;
  modal(`Cobrança — ${fabricante}`, `
    <div class="campo"><label>Prévia (é isso que vai ser colado no e-mail, em tabela)</label>
      <div style="border:1px solid var(--borda,#ddd);border-radius:8px;padding:10px;max-height:420px;overflow:auto;background:#fff">${textoHtml}</div>
    </div>
    <div class="dica">O botão copia já formatado como tabela — cole direto no corpo do e-mail (Outlook, Gmail etc.). Em lugares que só aceitam texto puro (WhatsApp), sai como lista.</div>`,
    'Copiar e registrar data', async () => {
      let copiado = false, comTabela = false;
      try {
        if (navigator.clipboard?.write && window.ClipboardItem) {
          await navigator.clipboard.write([new ClipboardItem({
            'text/html': new Blob([textoHtml], { type:'text/html' }),
            'text/plain': new Blob([textoPlano], { type:'text/plain' })
          })]);
          copiado = true; comTabela = true;
        }
      } catch (e) { /* cai no texto puro abaixo */ }
      if (!copiado) { try { await navigator.clipboard.writeText(textoPlano); copiado = true; } catch (e) {} }
      toast(copiado ? (comTabela ? 'Copiado com a tabela formatada.' : 'Texto copiado (sem formatação de tabela).') : 'Não deu pra copiar automaticamente — selecione o texto da prévia e copie manualmente.');
      await q(sb.from('doc_tecnico_notas').upsert({ fabricante, doc_tipo:docTipo, ultima_cobranca_em: hoje(), atualizado_em: new Date().toISOString() }, { onConflict:'fabricante,doc_tipo' }).select('id'));
      rotear();
      return false; // mantém o modal aberto
    });
}
