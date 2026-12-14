/* relatorio.js — Relatório consolidado (tela, PDF via impressão, exportação CSV). */

/* ---------- relatório consolidado ---------- */
function situacaoPos(p) {
  const st = ['valvula','atuador','redutor'].map(k => p[k + '_status']).filter(Boolean);
  if (st.some(x => DEFEITO.includes(x))) return 'DEFEITO';
  if (p.tipos_pendentes.length) return st.length ? 'INCOMPLETA' : 'VAZIA';
  if (Number(p.pecas_sem_sn) > 0) return 'SEM_SN';
  if (st.every(x => x === 'EM_OPERACAO')) return 'OPERACAO';
  return 'INSTALADA';
}
const SIT_POS = {
  OPERACAO:['Em operação','#16a34a'], INSTALADA:['Instalada — não comissionada','#0ea5e9'], SEM_SN:['Completa — SN pendente','#d97706'],
  INCOMPLETA:['Incompleta','#94a3b8'], VAZIA:['Aguardando instalação','#cbd5e1'], DEFEITO:['Com defeito','#dc2626']
};
function parametrosRel() {
  const u = new URLSearchParams(location.hash.split('?')[1] || '');
  return { modo: u.get('modo') || 'posicao', g: u.get('g') || '', f: u.get('f') || '', tipo: u.get('tipo') || '',
           sit: u.get('sit') || '', fab: u.get('fab') || '', folha: u.get('folha') || 'paisagem', vazias: u.get('vazias') || 'ocultar',
           toc: u.get('toc') || '', soc: u.get('soc') || '' };
}
const PROBLEMA = ['COM_DEFEITO', 'AGUARDANDO_MANUTENCAO', 'EM_MANUTENCAO'];
function dadosRelatorio(pr, pos, eq, ocs) {
  if (pr.modo === 'documentacao') {
    return eq.filter(e => DOC_TECNICO_POR_TIPO[e.tipo_codigo] && (!pr.g || e.galeria === pr.g)
      && (!pr.f || Number(String(e.filtro || '').replace(/\D/g,'')) === Number(pr.f))
      && (!pr.tipo || e.tipo_codigo === pr.tipo) && (!pr.fab || e.fabricante === pr.fab)
      && (!pr.sit || (e.doc_tecnico_status || 'pendente') === pr.sit))
      .sort((a, b) => a.fabricante.localeCompare(b.fabricante) || a.tag_rastreio.localeCompare(b.tag_rastreio));
  }
  if (pr.modo === 'ocorrencia') {
    return (ocs || []).filter(o => (!pr.g || o.galeria === pr.g) && (!pr.f || String(o.filtro_numero) === pr.f)
      && (!pr.toc || o.categoria === pr.toc) && (!pr.tipo || o.equipamento_tipo === pr.tipo)
      && (!pr.soc || (pr.soc === 'abertas' ? o.situacao !== 'ENCERRADA' : o.situacao === 'ENCERRADA')))
      .sort((a, b) => String(a.tag_local || 'ZZZ').localeCompare(String(b.tag_local || 'ZZZ')) || a.numero - b.numero);
  }
  if (pr.modo === 'posicao') {
    return pos.filter(p => (!pr.g || p.galeria === pr.g) && (!pr.f || String(p.filtro_numero) === pr.f)
      && (!pr.sit || situacaoPos(p) === pr.sit)
      && (pr.sit === 'VAZIA' || pr.vazias === 'mostrar' || situacaoPos(p) !== 'VAZIA')
      && (!pr.tipo || p.tipos_previstos.includes(pr.tipo))
      && (!pr.fab || ['valvula','atuador','redutor'].some(k => p[k + '_fabricante'] === pr.fab)));
  }
  return eq.filter(e => (!pr.g || e.galeria === pr.g) && (!pr.f || Number(String(e.filtro || '').replace(/\D/g,'')) === Number(pr.f))
    && (!pr.tipo || e.tipo_codigo === pr.tipo) && (!pr.fab || e.fabricante === pr.fab)
    && (!pr.sit || (pr.sit === 'SN_PENDENTE' ? e.sn_pendente : pr.sit === 'FORA' ? !e.posicao_id
         : pr.sit === 'PROBLEMA' ? PROBLEMA.includes(e.status_codigo) : pr.sit === 'COM_OC' ? Number(e.ocorrencias_abertas) > 0 : e.status_codigo === pr.sit)))
    .sort((a, b) => String(a.tag_local || 'ZZZ').localeCompare(String(b.tag_local || 'ZZZ')) || a.tag_rastreio.localeCompare(b.tag_rastreio));
}
async function telaRelatorio() {
  const pr = parametrosRel();
  const [pos, eqTudo, ocsTudo, tiposOc] = await Promise.all([carregarPosicoes(), carregarEquip(),
    pr.modo === 'ocorrencia' ? buscarTodos(() => sb.from('vw_ocorrencias').select('*').order('numero', { ascending:true })) : Promise.resolve([]),
    tiposOcorrencia()]);
  // "Posição" já vem só desta obra (carregarPosicoes filtra); equipamento e
  // ocorrência precisam do recorte manual (estoque é compartilhado entre obras).
  const eq = equipDaObra(eqTudo), ocs = ocsDaObra(ocsTudo);
  const linhas = dadosRelatorio(pr, pos, eq, ocs);
  const eqPorId = Object.fromEntries(eq.map(e => [e.id, e]));
  definirFolha(pr.folha);
  const galerias = [...new Set(pos.filter(p => p.galeria).map(p => p.galeria))];
  const filtrosN = [...new Set(pos.filter(p => !pr.g || p.galeria === pr.g).map(p => p.filtro_numero).filter(Boolean))].sort((a,b) => a - b);
  const sel = (nome, rot, ops) => `<div class="campo"><label>${rot}</label><select data-relf="${nome}">${ops.map(([v,l]) => `<option value="${esc(v)}" ${String(pr[nome]) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
  const opsSit = pr.modo === 'posicao'
    ? [['','Todas'], ...Object.entries(SIT_POS).map(([k,[l]]) => [k, l])]
    : pr.modo === 'documentacao'
    ? [['','Todos'], ['pendente','Pendente'], ['parcial','Parcial'], ['recebido','Recebido']]
    : [['','Todos'], ['PROBLEMA','⚠ Com problema (defeito, aguardando ou em manutenção)'], ['COM_OC','Com ocorrência aberta'],
       ...S.ref.status.map(s => [s.codigo, s.nome]), ['SN_PENDENTE','SN pendente'], ['FORA','Fora de posição']];

  // resumo quantitativo (sobre o recorte de galeria/filtro)
  const recorte = pos.filter(p => (!pr.g || p.galeria === pr.g) && (!pr.f || String(p.filtro_numero) === pr.f));
  const idsRecorte = new Set(recorte.map(p => p.posicao_id));
  const eqRecorte = eq.filter(e => (!pr.g && !pr.f) || idsRecorte.has(e.posicao_id));
  const r = resumoPos(recorte);
  const kp = [
    [recorte.length, 'Posições'], [`${r.inst}/${r.prev}`, 'Peças instaladas'], [`${r.pct}%`, 'Cobertura'],
    [eqRecorte.filter(e => e.status_codigo === 'EM_OPERACAO').length, 'Em operação'],
    [eqRecorte.filter(e => DEFEITO.includes(e.status_codigo)).length, 'Defeito / manutenção'],
    [eqRecorte.filter(e => e.sn_pendente).length, 'SN pendente'],
    [eqRecorte.reduce((n, e) => n + Number(e.ocorrencias_abertas || 0), 0), 'Ocorrências abertas']
  ];
  if (pr.modo === 'ocorrencia') {
    const pecas = [...new Set(linhas.map(o => o.equipamento_id))].map(id => eqPorId[id]).filter(Boolean);
    kp.splice(0, kp.length,
      [linhas.length, 'Ocorrências'], [linhas.filter(o => o.situacao !== 'ENCERRADA').length, 'Abertas / em andamento'],
      [linhas.filter(o => o.situacao === 'ENCERRADA').length, 'Encerradas'], [linhas.filter(o => o.data_a_confirmar).length, 'Data a confirmar'],
      [pecas.length, 'Peças envolvidas'], [pecas.filter(e => e.posicao_id).length, 'Hoje instaladas'], [pecas.filter(e => !e.posicao_id).length, 'Hoje fora de posição']);
  }
  if (pr.modo === 'documentacao') {
    kp.splice(0, kp.length,
      [linhas.length, 'Peças (FD/Databook)'],
      [linhas.filter(e => (e.doc_tecnico_status || 'pendente') === 'pendente').length, 'Pendentes'],
      [linhas.filter(e => e.doc_tecnico_status === 'parcial').length, 'Parciais'],
      [linhas.filter(e => e.doc_tecnico_status === 'recebido').length, 'Recebidos']);
  }
  const descFiltros = [pr.g && 'Galeria ' + pr.g, pr.f && 'Filtro ' + (pr.g || '') + String(pr.f).padStart(2,'0'), pr.tipo && tipoNome(pr.tipo),
    pr.modo === 'ocorrencia' && pr.toc && (tiposOc.find(t => t.codigo === pr.toc)?.nome || pr.toc),
    pr.modo === 'ocorrencia' && pr.soc && (pr.soc === 'abertas' ? 'Abertas / em andamento' : 'Encerradas'),
    pr.modo !== 'ocorrencia' && pr.fab, pr.modo !== 'ocorrencia' && pr.sit && (pr.modo === 'posicao' ? SIT_POS[pr.sit]?.[0] : (stInfo(pr.sit).nome !== pr.sit ? stInfo(pr.sit).nome : opsSit.find(o => o[0] === pr.sit)?.[1]))]
    .filter(Boolean).join(' · ') || 'Todos os registros';

  const celPeca = (p, k) => {
    if (!p.tipos_previstos.includes(k.toUpperCase())) return '<td class="fl">n/a</td>';
    if (!p[k + '_id']) return '<td class="fl">não instalado</td>';
    const s = stInfo(p[k + '_status']);
    return `<td><span class="sn">${p[k + '_sn'] ? esc(p[k + '_sn']) : 'SN pendente'}</span><span class="s"><i style="--c:${esc(s.cor)}"></i>${esc(s.nome)}</span></td>`;
  };
  const ondeHoje = e => !e ? '—' : e.tag_local ? `<span class="sn">${esc(e.tag_local)}</span><span class="s">instalada</span>`
    : '<span class="fl">fora de posição</span>' + (e.local_armazenamento ? '<span class="s">📍 ' + esc(e.local_armazenamento) + '</span>' : '<span class="s">local a confirmar</span>');
  const tabelaOc = () => `
    <table class="rel"><thead><tr><th>Ocorrência</th><th>Tipo / gravidade</th><th>Situação</th><th>Data</th><th>Peça</th>
      <th>Posição na época</th><th>Onde está hoje</th><th>Status atual</th><th>Resumo</th></tr></thead><tbody>
    ${linhas.map(o => { const e = eqPorId[o.equipamento_id]; const st = stInfo(e?.status_codigo || o.status_codigo); return `<tr>
      <td class="sn">${esc(o.codigo_oc)}</td>
      <td>${esc(o.tipo_nome)}<span class="s">${esc(GRAV[o.gravidade] || o.gravidade)}</span></td>
      <td>${o.situacao === 'ENCERRADA' ? 'Encerrada' + (o.encerrada_em ? '<span class="s">' + fmtD(o.encerrada_em) + '</span>' : '') : o.situacao === 'EM_ANDAMENTO' ? 'Em andamento' : 'Aberta'}</td>
      <td>${o.data_a_confirmar ? '<span class="fl">a confirmar</span>' : fmtD(o.data_ocorrencia)}</td>
      <td><span class="sn">${esc(o.tag_rastreio)}</span><span class="s">${esc(tipoNome(o.equipamento_tipo))} · SN ${esc(o.numero_serie || 'pendente')}</span></td>
      <td>${o.tag_local ? `<span class="sn">${esc(o.tag_local)}</span><span class="s">${esc(o.posicao_descricao || '')}</span>` : '—'}</td>
      <td>${ondeHoje(e)}</td>
      <td><span class="s sit"><i style="--c:${esc(st.cor)}"></i>${esc(st.nome)}</span></td>
      <td>${esc(o.titulo)}${o.acao_tomada ? '<span class="s">Ação: ' + esc(o.acao_tomada) + '</span>' : ''}</td></tr>`; }).join('')}
    </tbody></table>`;
  const tabelaDoc = () => `
    <table class="rel"><thead><tr><th>TAG rastreio</th><th>Tipo</th><th>Fabricante</th><th>SN</th><th>Documento</th><th>Status</th><th>Data</th><th>Observação</th><th>Localização</th></tr></thead><tbody>
    ${linhas.map(e => { const doc = DOC_TECNICO_POR_TIPO[e.tipo_codigo]; const st = e.doc_tecnico_status || 'pendente'; return `<tr>
      <td class="sn">${esc(e.tag_rastreio)}</td><td>${esc(tipoNome(e.tipo_codigo))}</td><td>${esc(e.fabricante)}</td>
      <td class="sn">${e.numero_serie ? esc(e.numero_serie) : '<span class="fl">pendente</span>'}</td>
      <td>${esc(DOC_TECNICO_NOME[doc])}</td>
      <td><span class="s sit"><i style="--c:${esc(COR_STATUS_DOC[st])}"></i>${esc(ROTULO_STATUS_DOC[st])}</span></td>
      <td>${e.doc_tecnico_recebido_em ? fmtD(e.doc_tecnico_recebido_em) : '—'}</td>
      <td>${esc(e.doc_tecnico_obs || '—')}</td>
      <td>${e.tag_local ? esc(e.tag_local) : '<span class="fl">fora de posição</span>'}</td></tr>`; }).join('')}
    </tbody></table>`;
  const tabela = pr.modo === 'documentacao' ? tabelaDoc() : pr.modo === 'ocorrencia' ? tabelaOc() : pr.modo === 'posicao' ? `
    <table class="rel"><thead><tr><th class="rx">Gal.</th><th class="rx">Filtro</th><th>Item</th><th>Posição</th><th>TAG local</th><th class="rx">TAG CEDAE</th>
      <th>Válvula (SN)</th><th>Atuador (SN)</th><th>Redutor (SN)</th><th>Situação</th><th>Ocorr.</th></tr></thead><tbody>
    ${linhas.map(p => { const [sl, sc] = SIT_POS[situacaoPos(p)]; return `<tr>
      <td class="rx">${esc(p.galeria || '—')}</td><td class="rx">${esc(p.filtro || '—')}</td><td>${esc(p.item ?? '')}</td><td>${esc(p.descricao)}${p.nivel === 'SUPERIOR' ? ' <span class="s">galeria superior</span>' : ''}</td>
      <td class="sn">${esc(p.tag_local)}</td><td class="rx">${esc(p.tag_consorcio || '—')}</td>
      ${celPeca(p,'valvula')}${celPeca(p,'atuador')}${celPeca(p,'redutor')}
      <td><span class="s sit"><i style="--c:${sc}"></i>${sl}</span>${p.tipos_pendentes.length && p.tipos_pendentes.length < p.tipos_previstos.length ? `<span class="s">falta: ${esc(p.tipos_pendentes.map(tipoNome).join(', '))}</span>` : ''}</td>
      <td>${Number(p.ocorrencias_abertas) || '—'}</td></tr>`; }).join('')}
    </tbody></table>` : `
    <table class="rel"><thead><tr><th>TAG rastreio</th><th>Tipo</th><th>Fabricante / modelo</th><th>SN</th><th>Localização</th><th class="rx">TAG CEDAE</th>
      <th>Status</th><th>Instalado em</th><th>Ocorr. (abertas)</th><th>NF</th><th>Doc. técnica</th></tr></thead><tbody>
    ${linhas.map(e => { const s = stInfo(e.status_codigo); const doc = DOC_TECNICO_POR_TIPO[e.tipo_codigo]; const dst = e.doc_tecnico_status || 'pendente'; return `<tr>
      <td class="sn">${esc(e.tag_rastreio)}</td><td>${esc(tipoNome(e.tipo_codigo))}</td><td>${esc(e.fabricante)}${e.modelo ? '<span class="s">' + esc(e.modelo) + '</span>' : ''}</td>
      <td class="sn">${e.numero_serie ? esc(e.numero_serie) : '<span class="fl">' + esc(SITUACAO_SN[e.situacao_sn] || 'pendente') + '</span>'}</td>
      <td>${e.tag_local ? `<span class="sn">${esc(e.tag_local)}</span><span class="s">${esc(e.posicao_descricao || '')}</span>` : '<span class="fl">fora de posição</span>' + (e.local_armazenamento ? '<span class="s">📍 ' + esc(e.local_armazenamento) + '</span>' : '')}</td>
      <td class="rx">${esc(e.tag_consorcio || '—')}</td>
      <td><span class="s sit"><i style="--c:${esc(s.cor)}"></i>${esc(s.nome)}</span></td>
      <td>${e.instalado_em ? fmtD(e.instalado_em) + (e.instalacao_data_estimada ? '<span class="s">estimada</span>' : '') : '—'}</td><td>${e.total_ocorrencias ? `${e.total_ocorrencias} (${e.ocorrencias_abertas})` : '—'}</td><td>${esc(e.nota_fiscal || '—')}</td>
      <td>${doc ? `<span class="s sit"><i style="--c:${esc(COR_STATUS_DOC[dst])}"></i>${esc(ROTULO_STATUS_DOC[dst])}</span>` : '<span class="fl">n/a</span>'}</td></tr>`; }).join('')}
    </tbody></table>`;

  const rotuloLinhas = pr.modo === 'posicao' ? 'posições' : pr.modo === 'ocorrencia' ? 'ocorrências' : pr.modo === 'documentacao' ? 'peças (doc. técnica)' : 'equipamentos';
  S.ultimoRel = { pr, linhas, descFiltros, eqPorId };
  const obra = S.obraAtual;
  return moldura('relatorio', `
    <div class="nao-imprimir">
      <div class="linha"><h1>Relatório consolidado</h1><span class="esp"></span>
        <button class="bt" data-csv>⬇ Excel (CSV)</button><button class="bt pri" data-pdf>🖨 Gerar PDF</button></div>
      <div class="sub">Escolha os filtros; o PDF e o Excel saem exatamente com o que está na tela.</div>
      <div class="filtros-rel">
        ${sel('modo', 'Relatório por', [['posicao','Posição (conjunto)'],['equipamento','Equipamento (peça)'],['ocorrencia','Ocorrência'],['documentacao','Documentação técnica (FD/Databook)']])}
        ${obraFlatUnidade() ? '' : sel('g', 'Galeria', [['','Todas'], ...galerias.map(g => [g, 'Galeria ' + g])])}
        ${sel('f', rotuloUnidade(false), [['','Todos'], ...filtrosN.map(n => [String(n), obraFlatUnidade() ? (rotuloUnidade(false) + ' ' + String(n).padStart(2,'0')) : (pr.g || 'Filtro ') + String(n).padStart(2,'0')])])}
        ${pr.modo === 'ocorrencia' ? sel('toc', 'Tipo de ocorrência', [['','Todos'], ...tiposOc.map(t => [t.codigo, t.nome])]) : ''}
        ${pr.modo === 'ocorrencia' ? sel('soc', 'Situação da ocorrência', [['','Todas'], ['abertas','Abertas / em andamento'], ['encerradas','Encerradas']]) : ''}
        ${sel('tipo', pr.modo === 'ocorrencia' ? 'Tipo de peça' : 'Tipo', [['','Todos'], ...S.ref.tipos.map(t => [t.codigo, t.nome])])}
        ${pr.modo !== 'ocorrencia' ? sel('fab', 'Fabricante', [['','Todos'], ...S.ref.fabricantes.map(f => [f.nome, f.nome])]) : ''}
        ${pr.modo !== 'ocorrencia' ? sel('sit', pr.modo === 'posicao' ? 'Situação' : 'Status', opsSit) : ''}
        ${pr.modo === 'posicao' ? sel('vazias', 'Posições aguardando instalação', [['ocultar','Ocultar'],['mostrar','Mostrar']]) : ''}
        ${sel('folha', 'Folha do PDF', [['paisagem','Deitada (recomendado)'],['retrato','Em pé']])}
        <div class="campo"><label>Emitido por (sai no PDF)</label><input data-emitido value="${esc(emitidoPor())}" placeholder="Ex.: Eduardo Fernandes — Qualidade"></div>
      </div>
      <details class="assin-ed"${S.assinAberto ? ' open' : ''}><summary>Assinaturas do PDF (${assinaturas().filter(x => x.cargo.trim()).length})</summary>
        <div class="sub" style="margin-top:6px">Até 4 campos. Deixe o cargo em branco para não imprimir aquele campo. Fica guardado neste navegador.</div>
        <div class="lin4">${assinaturas().map((x, i) => `<div>
          <label class="sub">Cargo / função ${i + 1}</label><input data-assin="${i}" data-campo="cargo" value="${esc(x.cargo)}" placeholder="Ex.: Supervisor de montagem">
          <label class="sub" style="display:block;margin-top:6px">Nome (opcional)</label><input data-assin="${i}" data-campo="nome" value="${esc(x.nome)}" placeholder="Deixe em branco para assinar à mão">
        </div>`).join('')}</div>
        <div style="margin-top:10px"><button type="button" class="bt peq" data-assin-padrao>Restaurar padrão</button></div>
      </details>
    </div>
    <div class="so-impressao rel-cab">
      <div><h1>${pr.modo === 'ocorrencia' ? 'Relatório de Ocorrências' : 'Relatório Consolidado de Equipamentos'}</h1>
        <div class="sub">${esc(obra?.nome || '')} · Rastreabilidade de válvulas, atuadores e redutores</div></div>
      <div class="meta">Emitido em ${fmtDH(new Date().toISOString())}<br>por <span data-emitido-pdf>${esc(emitidoPor())}</span><br>Filtros: ${esc(descFiltros)}</div>
    </div>
    <div class="so-impressao" style="font-weight:700;font-size:12px">1. Resumo quantitativo</div>
    <div class="rel-kpis">${kp.map(([n,l]) => `<div><b>${n}</b><span>${l}</span></div>`).join('')}</div>
    <div class="so-impressao" style="font-weight:700;font-size:12px;margin-bottom:6px">2. Relação detalhada — ${linhas.length} ${rotuloLinhas}</div>
    <div class="sub nao-imprimir" style="margin-bottom:6px">${linhas.length} ${rotuloLinhas} · ${esc(descFiltros)}</div>
    <div class="rel-wrap">${linhas.length ? tabela : '<div class="vazio">Nenhum registro com esses filtros.</div>'}</div>
    ${(() => { const a = assinaturas().filter(x => x.cargo.trim());
      return a.length ? `<div class="so-impressao assin" style="--n:${a.length}">${a.map(x => `<div>${x.nome.trim() ? `<b>${esc(x.nome)}</b>` : '<b>&nbsp;</b>'}${esc(x.cargo)}<div class="dt">Data: ____/____/______</div></div>`).join('')}</div>` : ''; })()}`);
}
function emitidoPor() {
  try { const v = localStorage.getItem('rastreio_emitido_por'); if (v && v.trim()) return v; } catch (e) {}
  return S.perfil?.nome || '';
}
const ASSIN_PADRAO = [
  { cargo: 'Supervisor da equipe de montagem', nome: '' },
  { cargo: 'Qualidade', nome: '' },
  { cargo: 'Gerente', nome: '' },
  { cargo: '', nome: '' },
];
function assinaturas() {
  try {
    const v = JSON.parse(localStorage.getItem('rastreio_assinaturas') || 'null');
    if (Array.isArray(v) && v.length === 4) return v.map(x => ({ cargo: String(x.cargo || ''), nome: String(x.nome || '') }));
  } catch (e) {}
  return ASSIN_PADRAO.map(x => ({ ...x }));
}
function salvarAssinaturas(lista) { try { localStorage.setItem('rastreio_assinaturas', JSON.stringify(lista)); } catch (e) {} }
function definirFolha(folha) {
  let st = document.getElementById('estilo-folha');
  if (!st) { st = document.createElement('style'); st.id = 'estilo-folha'; document.head.appendChild(st); }
  st.textContent = `@page{size:A4 ${folha === 'retrato' ? 'portrait' : 'landscape'};margin:9mm}`;
  document.body.classList.toggle('retrato', folha === 'retrato');
}
function exportarCSV() {
  const { pr, linhas, descFiltros, eqPorId } = S.ultimoRel;
  const peca = (p, k) => !p.tipos_previstos.includes(k.toUpperCase()) ? ['n/a',''] : !p[k + '_id'] ? ['não instalado',''] : [p[k + '_sn'] || 'SN pendente', stInfo(p[k + '_status']).nome];
  const cab = pr.modo === 'ocorrencia'
    ? ['Ocorrência','Tipo','Gravidade','Situação','Data','Data a confirmar','Encerrada em','Peça (TAG)','Tipo de peça','SN','Posição na época','Descrição da posição',
       'Hoje: posição','Hoje: local (fora de posição)','Status atual','Título','Descrição','Ação tomada','Responsável']
    : pr.modo === 'posicao'
    ? ['Galeria','Filtro','Item','Posição','Nível','TAG local','TAG CEDAE','Válvula SN','Válvula status','Válvula fabricante','Atuador SN','Atuador status','Atuador fabricante','Redutor SN','Redutor status','Redutor fabricante','Situação','Falta','Ocorrências abertas']
    : pr.modo === 'documentacao'
    ? ['TAG rastreio','Tipo','Fabricante','SN','Documento','Status','Data','Observação','TAG local','Local (fora de posição)']
    : ['TAG rastreio','Tipo','Fabricante','Modelo','SN','Situação SN','TAG local','Posição','Local (fora de posição)','TAG CEDAE','Status','Instalado em','Data estimada','Ocorrências','Ocorrências abertas','Nota fiscal','Garantia até','Doc. técnica'];
  const rows = linhas.map(x => pr.modo === 'ocorrencia'
    ? (e => [x.codigo_oc, x.tipo_nome, GRAV[x.gravidade] || x.gravidade, x.situacao === 'ENCERRADA' ? 'Encerrada' : x.situacao === 'EM_ANDAMENTO' ? 'Em andamento' : 'Aberta',
        x.data_a_confirmar ? '' : fmtD(x.data_ocorrencia), x.data_a_confirmar ? 'Sim' : 'Não', x.encerrada_em ? fmtD(x.encerrada_em) : '',
        x.tag_rastreio, tipoNome(x.equipamento_tipo), x.numero_serie, x.tag_local, x.posicao_descricao,
        e?.tag_local || '', e && !e.tag_local ? (e.local_armazenamento || 'a confirmar') : '', stInfo(e?.status_codigo || x.status_codigo).nome,
        x.titulo, x.descricao, x.acao_tomada, x.responsavel])(eqPorId[x.equipamento_id])
    : pr.modo === 'posicao'
    ? [x.galeria, x.filtro, x.item, x.descricao, x.nivel, x.tag_local, x.tag_consorcio,
       ...peca(x,'valvula'), x.valvula_fabricante, ...peca(x,'atuador'), x.atuador_fabricante, ...peca(x,'redutor'), x.redutor_fabricante,
       SIT_POS[situacaoPos(x)][0], x.tipos_pendentes.map(tipoNome).join(', '), x.ocorrencias_abertas]
    : pr.modo === 'documentacao'
    ? [x.tag_rastreio, tipoNome(x.tipo_codigo), x.fabricante, x.numero_serie, DOC_TECNICO_NOME[DOC_TECNICO_POR_TIPO[x.tipo_codigo]], ROTULO_STATUS_DOC[x.doc_tecnico_status || 'pendente'],
       x.doc_tecnico_recebido_em ? fmtD(x.doc_tecnico_recebido_em) : '', x.doc_tecnico_obs || '', x.tag_local || '', x.tag_local ? '' : (x.local_armazenamento || '')]
    : [x.tag_rastreio, tipoNome(x.tipo_codigo), x.fabricante, x.modelo, x.numero_serie, x.numero_serie ? 'Informado' : (SITUACAO_SN[x.situacao_sn] || 'Pendente'),
       x.tag_local, x.posicao_descricao, x.tag_local ? '' : (x.local_armazenamento || ''), x.tag_consorcio, stInfo(x.status_codigo).nome, x.instalado_em ? fmtD(x.instalado_em) : '', x.instalado_em ? (x.instalacao_data_estimada ? 'Sim' : 'Não') : '',
       x.total_ocorrencias, x.ocorrencias_abertas, x.nota_fiscal, x.garantia_ate ? fmtD(x.garantia_ate) : '',
       DOC_TECNICO_POR_TIPO[x.tipo_codigo] ? ROTULO_STATUS_DOC[x.doc_tecnico_status || 'pendente'] : 'n/a']);
  const cel = v => { const t = String(v ?? ''); return /[;"\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const txt = [[`Relatório consolidado de equipamentos — ${S.obraAtual?.nome || ''}`], [`Emitido em ${fmtDH(new Date().toISOString())} por ${emitidoPor()} — Filtros: ${descFiltros}`], [], cab, ...rows]
    .map(r => r.map(cel).join(';')).join('\r\n');
  const blob = new Blob(['\ufeff' + txt], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `relatorio_${pr.modo}_${hoje()}.csv`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Planilha gerada — abre direto no Excel.');
}
