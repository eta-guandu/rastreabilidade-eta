/* importacao.js — Importação em massa de peças em estoque (ex.: lista de atuadores
   recebidos em campo, com SN e observação, tudo do mesmo tipo/fabricante/local). */

function parseLinhasImportacao(texto) {
  return texto.split('\n').map(l => l.trim()).filter(Boolean).map((linha, i) => {
    let campos = linha.includes('\t') ? linha.split('\t') : linha.split(';');
    let sn = (campos[0] || '').replace(/\s+/g, '').toUpperCase();
    let obs = (campos.slice(1).join(' · ') || '').trim();
    return { i, linha, sn, obs };
  });
}

function validarLinhasImportacao(linhas, tp, existentes) {
  const vistos = {};
  return linhas.map(l => {
    let erro = '', status = 'novo', tagExistente = '';
    if (!l.sn) erro = 'SN vazio.';
    else if (tp.formato_sn && !(new RegExp(tp.formato_sn)).test(l.sn)) erro = `Formato inválido (${tp.formato_sn_descricao || tp.formato_sn}).`;
    else if (vistos[l.sn]) erro = `Duplicado nesta lista (linha ${vistos[l.sn]}).`;
    else if (existentes.has(l.sn)) { status = 'existe'; tagExistente = existentes.get(l.sn); }
    if (!erro) vistos[l.sn] = l.i + 1;
    return { ...l, erro, status: erro ? 'erro' : status, tagExistente };
  });
}

function linhaPreviewImportacao(l) {
  const cor = l.status === 'erro' ? '#dc2626' : l.status === 'existe' ? '#92400e' : '#16a34a';
  const texto = l.status === 'erro' ? l.erro : l.status === 'existe' ? `já existe (${esc(l.tagExistente)}) — não será importada` : 'nova';
  return `<div class="li" style="--tc:${cor};padding:6px 10px"><div style="min-width:0;flex:1">
    <b class="mono">${esc(l.sn || '(vazio)')}</b>${l.obs ? ` · ${esc(l.obs)}` : ''}
    <div class="sub" style="color:${cor}">${texto}</div></div></div>`;
}

function abrirImportacaoMassa() {
  const tipos = S.ref.tipos;
  const corpo = `<div data-erro></div>
    <div class="info">Cola uma peça por linha: número de série, e opcionalmente (separado por TAB ou ;) uma observação — dá pra colar direto de uma coluna do Excel/planilha. Tipo, fabricante e local valem para a lista inteira; se tiver mais de uma combinação, importe em lotes separados.</div>
    <div class="dupla">
      <div class="campo"><label>Tipo</label><select name="tipo" data-campo>${tipos.map(t => `<option value="${t.codigo}">${esc(t.nome)}</option>`).join('')}</select></div>
      <div class="campo"><label>Fabricante</label><select name="fab">${S.ref.fabricantes.map(f => `<option value="${f.id}">${esc(f.nome)}</option>`).join('')}</select></div>
    </div>
    ${(S.ref.obras || []).length > 1 ? `<div class="campo"><label>Obra / centro de custo</label><select name="obra_id" required>
      ${S.ref.obras.map(o => `<option value="${o.id}" ${o.codigo === S.obraAtual?.codigo ? 'selected' : ''}>${esc(o.nome)}</option>`).join('')}
    </select></div>` : ''}
    ${campoLocal('local_armazenamento', 'Onde as peças ficam guardadas', 'Almoxarifado')}
    <div class="campo"><label>Lista (uma peça por linha)</label><textarea name="lista" data-campo rows="8" placeholder="46463&#9;Destino: Linha de Ar&#10;46442&#9;Destino: Linha de Ar&#10;46464"></textarea></div>
    <div class="campo"><label>Pré-visualização</label><div class="lista" data-preview style="max-height:260px;overflow:auto"><div class="vazio">Cole a lista acima.</div></div></div>
    <div data-resumo></div>`;

  const atualizarPreview = form => {
    const tipo = form.querySelector('[name=tipo]').value;
    const tp = tipos.find(t => t.codigo === tipo);
    const texto = form.querySelector('[name=lista]').value;
    const linhas = parseLinhasImportacao(texto);
    const pv = form.querySelector('[data-preview]');
    const resumo = form.querySelector('[data-resumo]');
    if (!linhas.length) { pv.innerHTML = '<div class="vazio">Cole a lista acima.</div>'; resumo.innerHTML = ''; return { tp, linhas: [] }; }
    const existentes = new Map((S.equip || []).filter(e => e.tipo_codigo === tipo && e.numero_serie).map(e => [e.numero_serie, e.tag_rastreio]));
    const validadas = validarLinhasImportacao(linhas, tp, existentes);
    pv.innerHTML = validadas.map(linhaPreviewImportacao).join('');
    const novos = validadas.filter(l => l.status === 'novo').length;
    const existem = validadas.filter(l => l.status === 'existe').length;
    const erros = validadas.filter(l => l.status === 'erro').length;
    resumo.innerHTML = `<div class="sub"><b>${novos}</b> nova(s) · <b>${existem}</b> já existe(m) (não serão importadas) · <b>${erros}</b> com erro</div>`;
    return { tp, linhas: validadas };
  };

  modal('Importar peças em massa', corpo, 'Importar peças novas', async (form, erro) => {
    const { tp, linhas } = atualizarPreview(form);
    if (!linhas.length) return erro('Cole ao menos uma linha.');
    if (linhas.some(l => l.status === 'erro')) return erro('Há linhas com erro na pré-visualização — corrija antes de importar.');

    // Confere de novo direto no banco (lista pode ter ficado desatualizada): evita duplicar
    // peça que outra pessoa cadastrou enquanto esse modal estava aberto.
    const sns = linhas.filter(l => l.status === 'novo').map(l => l.sn);
    if (!sns.length) return erro('Nenhuma peça nova para importar — todas já existem.');
    const jaExistem = await q(sb.from('equipamentos').select('numero_serie,tag_rastreio').eq('tipo_codigo', tp.codigo).in('numero_serie', sns));
    const existentesAgora = new Map(jaExistem.map(e => [e.numero_serie, e.tag_rastreio]));
    const novos = linhas.filter(l => l.status === 'novo' && !existentesAgora.has(l.sn));
    const puladas = linhas.filter(l => l.status === 'novo' && existentesAgora.has(l.sn));
    if (!novos.length) return erro('Nenhuma peça nova para importar — todas já foram cadastradas (por você ou outra pessoa) enquanto a lista estava aberta.');

    const f = new FormData(form);
    const local = (f.get('local_armazenamento') || '').trim() || null;
    const fabricanteId = f.get('fab');
    const obraId = f.get('obra_id') || null;
    const registros = novos.map(l => ({ tipo_codigo: tp.codigo, fabricante_id: fabricanteId, numero_serie: l.sn, local_armazenamento: local, observacoes: l.obs || null, obra_id: obraId }));
    const inseridas = await q(sb.from('equipamentos').insert(registros).select('tag_rastreio'));
    invalidar();
    toast(`${inseridas.length} peça(s) importada(s)` + (puladas.length ? ` · ${puladas.length} já existia(m) e foi(ram) pulada(s): ${puladas.map(l => l.sn).join(', ')}` : '.'), 6000);
    return true; // fecha o modal e atualiza a tela (Estoque já mostra as peças novas)
  }, form => {
    form.classList.add('larga');
    atualizarPreview(form);
    form.addEventListener('input', () => { if (form.dataset.concluido !== '1') atualizarPreview(form); });
    form.addEventListener('change', ev => { if (ev.target.name === 'tipo' && form.dataset.concluido !== '1') atualizarPreview(form); });
  });
}

/* =====================================================================
   ASSISTENTE DE IMPORTAÇÃO DE PLANILHA (apuração/levantamento de campo)
   Sobe um .xlsx/.csv real (não precisa colar), casa por número de série
   com o que já está cadastrado, e mostra uma prévia do que vai mudar
   (peça nova, status divergente, sem mudança) antes de aplicar — é o
   mesmo raciocínio usado manualmente nas reconciliações de planilha,
   só que dentro do próprio app.
   ===================================================================== */
let IMP = null; // { linhas, nomeArquivo, tipoPadrao, fabPadrao, statusMapa:{}, selecionados:Set }

function normalizarTx(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

const STATUS_SINONIMOS = {
  'em operacao': 'EM_OPERACAO', 'operando': 'EM_OPERACAO', 'operacao': 'EM_OPERACAO', 'em uso': 'EM_OPERACAO',
  'instalado': 'INSTALADO_NAO_COMISSIONADO', 'instalado nao comissionado': 'INSTALADO_NAO_COMISSIONADO', 'nao comissionado': 'INSTALADO_NAO_COMISSIONADO',
  'estoque': 'EM_ESTOQUE', 'em estoque': 'EM_ESTOQUE', 'armazenado': 'EM_ESTOQUE', 'almoxarifado': 'EM_ESTOQUE',
  'em manutencao': 'EM_MANUTENCAO', 'manutencao': 'EM_MANUTENCAO',
  'aguardando manutencao': 'AGUARDANDO_MANUTENCAO',
  'com defeito': 'COM_DEFEITO', 'defeito': 'COM_DEFEITO', 'defeituoso': 'COM_DEFEITO', 'danificado': 'COM_DEFEITO', 'quebrado': 'COM_DEFEITO', 'oxidado': 'COM_DEFEITO',
  'retirado': 'RETIRADO',
  'baixado': 'BAIXADO', 'baixa': 'BAIXADO', 'descartado': 'BAIXADO',
  'substituido': 'SUBSTITUIDO', 'substituída': 'SUBSTITUIDO',
};
function mapearStatusTexto(txt) {
  const n = normalizarTx(txt);
  if (!n) return null;
  if (STATUS_SINONIMOS[n]) return STATUS_SINONIMOS[n];
  for (const [chave, cod] of Object.entries(STATUS_SINONIMOS)) if (n.includes(chave)) return cod;
  return null;
}

const COLUNAS_SINONIMOS = {
  sn: ['sn', 'numero de serie', 'n de serie', 'n serie', 'serie', 'numero serie'],
  status: ['status', 'situacao', 'estado'],
  tipo: ['tipo', 'tipo de equipamento', 'equipamento'],
  fabricante: ['fabricante', 'marca'],
  obs: ['observacao', 'observacoes', 'obs', 'nota', 'notas'],
};
function detectarColuna(cabecalho, chaves) {
  const idx = cabecalho.findIndex(h => chaves.includes(normalizarTx(h)));
  if (idx !== -1) return idx;
  return cabecalho.findIndex(h => { const n = normalizarTx(h); return chaves.some(c => n.includes(c)); });
}

/* lê o arquivo (xlsx/xls via SheetJS já carregado no index.html; csv/txt na mão) e devolve
   uma matriz de linhas (array de arrays de texto), a primeira sendo o cabeçalho */
function lerArquivoPlanilha(file) {
  return new Promise((resolve, reject) => {
    const nome = file.name.toLowerCase();
    const leitor = new FileReader();
    leitor.onerror = () => reject(new Error('Não consegui ler o arquivo.'));
    if (nome.endsWith('.csv') || nome.endsWith('.txt')) {
      leitor.onload = () => {
        const sep = (leitor.result.match(/;/g) || []).length > (leitor.result.match(/,/g) || []).length ? ';' : ',';
        resolve(leitor.result.split(/\r?\n/).filter(l => l.trim()).map(l => l.split(sep).map(c => c.trim())));
      };
      leitor.readAsText(file, 'utf-8');
    } else {
      leitor.onload = () => {
        if (!window.XLSX) return reject(new Error('Biblioteca de planilha não carregou (sem conexão?). Tente novamente com internet.'));
        const wb = XLSX.read(leitor.result, { type: 'array' });
        const aba = wb.Sheets[wb.SheetNames[0]];
        resolve(XLSX.utils.sheet_to_json(aba, { header: 1, raw: false, defval: '' }).filter(l => l.some(c => String(c).trim())));
      };
      leitor.readAsArrayBuffer(file);
    }
  });
}

async function processarArquivoImportacao(file) {
  const aoa = await lerArquivoPlanilha(file);
  if (aoa.length < 2) throw new Error('Planilha vazia ou sem linhas de dados.');
  const cab = aoa[0];
  const col = {
    sn: detectarColuna(cab, COLUNAS_SINONIMOS.sn),
    status: detectarColuna(cab, COLUNAS_SINONIMOS.status),
    tipo: detectarColuna(cab, COLUNAS_SINONIMOS.tipo),
    fabricante: detectarColuna(cab, COLUNAS_SINONIMOS.fabricante),
    obs: detectarColuna(cab, COLUNAS_SINONIMOS.obs),
  };
  if (col.sn === -1) throw new Error('Não encontrei uma coluna de número de série no arquivo. Renomeie a coluna pra algo como "SN" ou "Número de série".');
  const linhas = aoa.slice(1).map((l, i) => ({
    i, sn: String(l[col.sn] || '').replace(/\s+/g, '').toUpperCase(),
    tipoTxt: col.tipo !== -1 ? String(l[col.tipo] || '').trim() : '',
    fabTxt: col.fabricante !== -1 ? String(l[col.fabricante] || '').trim() : '',
    statusTxt: col.status !== -1 ? String(l[col.status] || '').trim() : '',
    obsTxt: col.obs !== -1 ? String(l[col.obs] || '').trim() : '',
  })).filter(l => l.sn || l.tipoTxt || l.statusTxt || l.obsTxt);
  return { colunasEncontradas: col, linhas };
}

function resolverTipo(row) {
  if (row.tipoTxt) {
    const n = normalizarTx(row.tipoTxt);
    const t = S.ref.tipos.find(t => normalizarTx(t.codigo) === n || normalizarTx(t.nome) === n || n.includes(normalizarTx(t.nome)));
    if (t) return t.codigo;
  }
  return IMP.tipoPadrao || null;
}
function resolverFabricante(row) {
  if (row.fabTxt) {
    const n = normalizarTx(row.fabTxt);
    const f = S.ref.fabricantes.find(f => normalizarTx(f.nome) === n || n.includes(normalizarTx(f.nome)));
    if (f) return f.id;
  }
  return IMP.fabPadrao || null;
}
function resolverStatus(row) {
  if (!row.statusTxt) return { cod: null, origem: 'nenhuma' };
  const auto = mapearStatusTexto(row.statusTxt);
  if (auto) return { cod: auto, origem: 'auto' };
  const n = normalizarTx(row.statusTxt);
  if (IMP.statusMapa[n]) return { cod: IMP.statusMapa[n], origem: 'manual' };
  return { cod: null, origem: 'desconhecido' };
}

/* calcula, pra cada linha, o que vai acontecer (novo/diverge/sem_mudanca/erro) —
   recalculado a cada render porque depende de tipo/fabricante padrão e do
   mapeamento de status, que o usuário pode ajustar sem reler o arquivo */
function calcularAcoesImportacao() {
  const vistos = {};
  return IMP.linhas.map(row => {
    if (!row.sn) return { ...row, acao: 'erro', msg: 'SN vazio.' };
    const tipo = resolverTipo(row);
    if (!tipo) return { ...row, acao: 'erro', msg: 'Tipo não identificado (escolha um tipo padrão acima, ou preencha a coluna Tipo).' };
    const chave = tipo + '|' + row.sn;
    if (vistos[chave]) return { ...row, acao: 'erro', msg: `Duplicado nesta planilha (linha ${vistos[chave]}).` };
    vistos[chave] = row.i + 2;
    const { cod: statusCod, origem: statusOrigem } = resolverStatus(row);
    const existente = (S.equip || []).find(e => e.tipo_codigo === tipo && e.numero_serie === row.sn);
    if (!existente) {
      const fab = resolverFabricante(row);
      if (!fab) return { ...row, acao: 'erro', msg: 'Fabricante não identificado (escolha um fabricante padrão acima, ou preencha a coluna Fabricante).', tipo };
      return { ...row, acao: 'novo', tipo, fab, statusCod };
    }
    if (row.statusTxt && !statusCod) return { ...row, acao: 'erro', msg: `Status "${row.statusTxt}" não reconhecido — mapeie no quadro acima.`, tipo, existente };
    if (statusCod && statusCod !== existente.status_codigo) return { ...row, acao: 'diverge', tipo, statusCod, existente };
    return { ...row, acao: 'sem_mudanca', tipo, existente };
  });
}

function nomeStatus(cod) { return S.ref.status.find(s => s.codigo === cod)?.nome || cod; }

function linhaImportacao(l, idx) {
  const cores = { novo: '#16a34a', diverge: '#d97706', sem_mudanca: '#64748b', erro: '#dc2626' };
  const rotulos = {
    novo: 'nova — vai cadastrar',
    diverge: `${nomeStatus(l.existente.status_codigo)} → ${nomeStatus(l.statusCod)}`,
    sem_mudanca: 'já está igual no sistema',
    erro: l.msg,
  };
  const marcavel = l.acao === 'novo' || l.acao === 'diverge';
  return `<label class="li" style="--tc:${cores[l.acao]};padding:6px 10px;cursor:${marcavel ? 'pointer' : 'default'}">
    ${marcavel ? `<input type="checkbox" data-imp-check="${idx}" ${IMP.selecionados.has(idx) ? 'checked' : ''} style="margin-right:4px">` : '<span style="width:17px;display:inline-block"></span>'}
    <div style="min-width:0;flex:1">
      <b class="mono">${esc(l.sn)}</b>${l.tipo ? ` · ${esc(tipoNome(l.tipo))}` : ''}${l.existente ? ` · ${esc(l.existente.tag_rastreio)}` : ''}
      <div class="sub" style="color:${cores[l.acao]}">${esc(rotulos[l.acao])}</div>
    </div></label>`;
}

async function telaImportar() {
  if (!admin()) return moldura('importar', '<div class="vazio">Só administradores podem usar o assistente de importação.</div>');
  await carregarEquip();
  const tipos = S.ref.tipos, fabricantes = S.ref.fabricantes;

  if (!IMP) {
    return moldura('importar', `
      <div class="trilha"><a href="#/estoque">Estoque</a> › Importar planilha</div>
      <h1>📥 Importar planilha de apuração</h1>
      <div class="sub">Sobe um .xlsx ou .csv de uma apuração/levantamento de campo. O assistente casa as peças pelo número de série, mostra o que é novo e o que mudou de status antes de aplicar qualquer coisa.</div>
      <div class="campo" style="max-width:420px;margin-top:16px">
        <label>Arquivo (.xlsx ou .csv)</label>
        <input type="file" accept=".xlsx,.xls,.csv,.txt" data-imp-arquivo>
      </div>
      <div class="info" style="margin-top:12px">Dica: se a planilha tiver colunas de <b>Status/Situação</b>, <b>Tipo</b> e <b>Fabricante</b>, o assistente tenta reconhecer sozinho. Sem essas colunas, você escolhe um valor padrão pra planilha inteira.</div>`);
  }

  const linhas = calcularAcoesImportacao();
  const statusDesconhecidos = [...new Set(linhas.filter(l => l.acao === 'erro' && l.statusTxt && !mapearStatusTexto(l.statusTxt)).map(l => l.statusTxt))];
  const grupos = ['novo', 'diverge', 'sem_mudanca', 'erro'];
  const rotulosGrupo = { novo: 'Peças novas (cadastrar)', diverge: 'Status divergente', sem_mudanca: 'Sem mudança', erro: 'Precisa de atenção' };
  const selecionaveis = linhas.map((l, i) => ({ l, i })).filter(x => x.l.acao === 'novo' || x.l.acao === 'diverge');

  return moldura('importar', `
    <div class="trilha"><a href="#/estoque">Estoque</a> › Importar planilha</div>
    <div class="linha"><h1>📥 Importar planilha de apuração</h1><span class="esp"></span><button class="bt peq" data-imp-cancelar>Cancelar / trocar arquivo</button></div>
    <div class="sub">Arquivo: <b>${esc(IMP.nomeArquivo)}</b> · ${linhas.length} linha(s) lida(s)</div>

    <div class="dupla" style="margin-top:14px">
      <div class="campo"><label>Tipo padrão <span class="s">(pra linhas sem coluna Tipo)</span></label>
        <select data-imp-tipo-padrao><option value="">—</option>${tipos.map(t => `<option value="${t.codigo}" ${IMP.tipoPadrao === t.codigo ? 'selected' : ''}>${esc(t.nome)}</option>`).join('')}</select></div>
      <div class="campo"><label>Fabricante padrão <span class="s">(pra peças novas sem coluna Fabricante)</span></label>
        <select data-imp-fab-padrao><option value="">—</option>${fabricantes.map(f => `<option value="${f.id}" ${IMP.fabPadrao === f.id ? 'selected' : ''}>${esc(f.nome)}</option>`).join('')}</select></div>
    </div>

    ${statusDesconhecidos.length ? `<div class="campo" style="margin-top:10px"><label>Textos de status que não reconheci — mapeie pra um status do sistema:</label>
      ${statusDesconhecidos.map(txt => `<div class="linha" style="gap:8px;margin-top:4px">
        <span class="mono" style="min-width:160px">${esc(txt)}</span>
        <select data-imp-status-mapa="${esc(normalizarTx(txt))}">
          <option value="">(ignorar — não mudar status)</option>
          ${S.ref.status.map(s => `<option value="${s.codigo}">${esc(s.nome)}</option>`).join('')}
        </select></div>`).join('')}</div>` : ''}

    <div class="linha" style="margin-top:16px"><h2>Prévia</h2><span class="esp"></span>
      <button class="bt pri" data-imp-aplicar ${selecionaveis.filter(x => IMP.selecionados.has(x.i)).length ? '' : 'disabled'}>Aplicar ${selecionaveis.filter(x => IMP.selecionados.has(x.i)).length} selecionada(s)</button></div>
    ${grupos.map(g => {
      const doGrupo = linhas.map((l, i) => ({ l, i })).filter(x => x.l.acao === g);
      if (!doGrupo.length) return '';
      return `<details${doGrupo.length <= 8 ? ' open' : ''}>
        <summary class="nivel"><span class="seta">▸</span>${esc(rotulosGrupo[g])} · ${doGrupo.length}</summary>
        <div class="lista">${doGrupo.map(x => linhaImportacao(x.l, x.i)).join('')}</div>
      </details>`;
    }).join('')}`);
}

async function aplicarImportacao() {
  const linhas = calcularAcoesImportacao();
  const novos = linhas.map((l, i) => ({ l, i })).filter(x => IMP.selecionados.has(x.i) && x.l.acao === 'novo');
  const diverges = linhas.map((l, i) => ({ l, i })).filter(x => IMP.selecionados.has(x.i) && x.l.acao === 'diverge');
  let okNovos = 0, okDiverge = 0; const falhas = [];

  if (novos.length) {
    try {
      const registros = novos.map(x => ({ tipo_codigo: x.l.tipo, fabricante_id: x.l.fab, numero_serie: x.l.sn,
        status_codigo: x.l.statusCod || undefined, observacoes: x.l.obsTxt || null }));
      const inseridos = await q(sb.from('equipamentos').insert(registros).select('tag_rastreio'));
      okNovos = inseridos.length;
    } catch (e) { falhas.push(`Peças novas: ${msgErro(e)}`); }
  }
  for (const x of diverges) {
    try {
      const obs = x.l.existente.observacoes ? x.l.existente.observacoes + '\n' : '';
      await q(sb.from('equipamentos').update({ status_codigo: x.l.statusCod,
        observacoes: obs + `Status atualizado via importação de planilha (${new Date().toLocaleDateString('pt-BR')})${x.l.obsTxt ? ': ' + x.l.obsTxt : '.'}` })
        .eq('id', x.l.existente.id).select('id').single());
      okDiverge++;
    } catch (e) { falhas.push(`${x.l.existente.tag_rastreio} (SN ${x.l.sn}): ${msgErro(e)}`); }
  }
  invalidar();
  const resumo = `${okNovos} peça(s) nova(s) cadastrada(s), ${okDiverge} status atualizado(s)` + (falhas.length ? ` · ${falhas.length} falha(s): ${falhas.join(' · ')}` : '.');
  toast(resumo, 9000);
  IMP.selecionados.clear();
  rotear();
}
