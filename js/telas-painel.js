/* telas-painel.js — Login, painel inicial e helpers de posição/equipamento usados em várias telas. */

/* =====================================================================
   TELAS
   ===================================================================== */
function moldura(ativo, conteudo) {
  const obra = S.obraAtual;
  const primeiraGaleria = encodeURIComponent((S.posicoes || []).find(p => p.galeria)?.galeria || 'A');
  const links = [['#/','Painel','▦','painel','Painel'],['#/g/'+primeiraGaleria,'Filtros','◫','filtros','Filtros'],['#/busca','Buscar','⌕','busca','Buscar'],
    ['#/ocorrencias','Ocorrências','⚠','ocorrencias','Ocorr.'],['#/estoque','Estoque','▤','estoque','Estoque'],['#/documentacao','Documentação','📄','documentacao','Doc.'],
    ['#/relatorio','Relatório','▣','relatorio','Relat.'],['#/conta','Conta','◉','conta','Conta']];
  const multiplas = (S.ref.obras || []).length > 1;
  const idObra = multiplas
    ? `<select class="obra-sel" data-obra-sel aria-label="Obra atual">${S.ref.obras.map(o => `<option value="${esc(o.codigo)}" ${o.codigo === obra?.codigo ? 'selected' : ''}>${esc(o.nome)}</option>`).join('')}</select>`
    : `<small>${esc(obra?.nome || '')}</small>`;
  return `
  <header class="top">
    <div class="marca">Rastreabilidade de Equipamentos${idObra}</div>
    <nav>${links.map(l => `<a href="${l[0]}" class="${ativo === l[3] ? 'on' : ''}">${l[1]}</a>`).join('')}</nav>
    <span class="papel" title="${esc(S.perfil.nome)}">${esc(S.perfil.papel)}</span>
  </header>
  <main>${conteudo}</main>
  <nav class="baixo">${links.map(l => `<a href="${l[0]}" class="${ativo === l[3] ? 'on' : ''}"><b>${l[2]}</b>${l[4]}</a>`).join('')}</nav>`;
}

/* ---------- login ---------- */
function telaLogin(erro) {
  $('#app').innerHTML = `
  <div class="login"><form id="flogin" autocomplete="on">
    <h1>Rastreabilidade</h1>
    <div class="sub" style="margin-bottom:18px">Gestão de válvulas, atuadores e redutores</div>
    ${erro ? `<div class="erro">${esc(erro)}</div>` : ''}
    <div class="campo"><label for="lemail">E-mail</label><input id="lemail" name="email" type="email" required autocomplete="username"></div>
    <div class="campo"><label for="lsenha">Senha</label><input id="lsenha" name="senha" type="password" required autocomplete="current-password"></div>
    <button class="bt pri" style="width:100%" type="submit">Entrar</button>
    <div class="sub" style="margin-top:10px;font-size:12px"><a href="javascript:void 0" id="lesqueci">Esqueci minha senha</a></div>
    <div class="sub" style="margin-top:14px;font-size:12px">Acesso restrito. Peça seu login ao administrador.</div>
  </form></div>`;
  $('#flogin').onsubmit = async ev => {
    ev.preventDefault();
    const b = ev.target.querySelector('button'); b.disabled = true; b.textContent = 'Entrando…';
    const f = new FormData(ev.target);
    const { data, error } = await sb.auth.signInWithPassword({ email: f.get('email').trim(), password: f.get('senha') });
    if (error) return telaLogin(msgErro(error));
    S.sessao = data.session; await iniciar();
  };
  $('#lesqueci').onclick = () => modal('Esqueci minha senha', `<div data-erro></div>
      <div class="info">Informe o e-mail cadastrado. Se existir uma conta com esse e-mail, enviamos um link para você criar uma senha nova.</div>
      <div class="campo"><label>E-mail</label><input type="email" name="email" required autocomplete="username"></div>`,
      'Enviar link', async (form, erro) => {
        const email = new FormData(form).get('email').trim();
        const { error: err } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
        if (err) return erro(msgErro(err));
        toast('Se o e-mail existir, enviamos um link de recuperação. Confira também o spam.');
        return true;
      });
}

/* ---------- redefinir senha (após clicar no link recebido por e-mail) ---------- */
function telaRedefinirSenha(erro) {
  $('#app').innerHTML = `
  <div class="login"><form id="fredefinir" autocomplete="off">
    <h1>Nova senha</h1>
    <div class="sub" style="margin-bottom:18px">Defina uma nova senha para sua conta.</div>
    ${erro ? `<div class="erro">${esc(erro)}</div>` : ''}
    <div class="campo"><label for="rs1">Nova senha (mínimo 8 caracteres)</label><input id="rs1" name="s1" type="password" required autocomplete="new-password"></div>
    <div class="campo"><label for="rs2">Repita a nova senha</label><input id="rs2" name="s2" type="password" required autocomplete="new-password"></div>
    <button class="bt pri" style="width:100%" type="submit">Salvar nova senha</button>
  </form></div>`;
  $('#fredefinir').onsubmit = async ev => {
    ev.preventDefault();
    const b = ev.target.querySelector('button'); b.disabled = true; const txt = b.textContent; b.textContent = 'Salvando…';
    const f = new FormData(ev.target);
    const reabilitar = () => { b.disabled = false; b.textContent = txt; };
    if (f.get('s1').length < 8) { reabilitar(); return telaRedefinirSenha('A senha deve ter pelo menos 8 caracteres.'); }
    if (f.get('s1') !== f.get('s2')) { reabilitar(); return telaRedefinirSenha('As senhas não conferem.'); }
    const { error } = await sb.auth.updateUser({ password: f.get('s1') });
    if (error) { reabilitar(); return telaRedefinirSenha(msgErro(error)); }
    S.redefinindoSenha = false;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    location.hash = '#/';
    toast('Senha definida com sucesso. Bem-vindo(a)!');
    await iniciar();
  };
}

/* ---------- painel ---------- */
async function telaPainel() {
  const [pos, eqTudo] = await Promise.all([carregarPosicoes(), carregarEquip()]);
  const eq = equipDaObra(eqTudo); // peças instaladas desta obra + todo o estoque compartilhado
  // Contagem de ocorrências abertas: soma o campo já trazido por peça na view
  // (ocorrencias_abertas), olhando só para as peças desta obra (eq), em vez de
  // uma consulta à parte sem recorte — assim cada obra vê só as suas.
  S.ocAbertas = eq.reduce((n, e) => n + Number(e.ocorrencias_abertas || 0), 0);
  const r = resumoPos(pos);
  const conta = (tipo) => {
    const prev = pos.filter(p => p.tipos_previstos.includes(tipo)).length;
    const inst = pos.filter(p => p.tipos_previstos.includes(tipo) && !p.tipos_pendentes.includes(tipo)).length;
    return { prev, inst };
  };
  const v = conta('VALVULA'), a = conta('ATUADOR'), rd = conta('REDUTOR');
  const defeito = eq.filter(e => DEFEITO.includes(e.status_codigo));
  const semSn = eq.filter(e => e.sn_pendente);
  const estoque = eq.filter(e => !e.posicao_id && e.status_codigo !== 'BAIXADO');
  const galerias = [...new Set(pos.filter(p => p.galeria).map(p => p.galeria))];
  // Documentação técnica (FD/Databook) pendente ou parcial, só das peças que exigem esse documento
  const docPendente = eq.filter(e => DOC_TECNICO_POR_TIPO[e.tipo_codigo] && e.doc_tecnico_status !== 'recebido').length;
  const kpi = (n, de, l, cls='') => `<div class="kpi ${cls}"><div class="n">${n}${de != null ? ` <small>/ ${de}</small>` : ''}</div><div class="l">${l}</div>${de ? barra(Math.round(n*100/de)) : ''}</div>`;
  const temAtencao = defeito.length || semSn.length || (S.ocAbertas ?? 0) > 0;
  // "Peças com defeito" agrupadas por galeria, para o técnico escanear a sua área primeiro.
  // Obs.: o rótulo do grupo sem galeria é de propósito diferente do KPI "peças fora de
  // posição (estoque)" ao lado — aqui é só o recorte de quais peças COM DEFEITO estão
  // sem posição, não o total geral de peças fora de posição.
  const defeitoPorGaleria = {};
  defeito.forEach(e => { const g = e.galeria || 'Com defeito, sem posição'; (defeitoPorGaleria[g] ||= []).push(e); });
  const gruposDefeito = Object.keys(defeitoPorGaleria).sort();

  /* ---------- dados dos gráficos ---------- */
  // Visão geral: todos os equipamentos desta obra, agrupados por status num punhado de categorias.
  const BALDES_STATUS = [
    { nome: 'Em operação', cor: 'var(--ok)', codigos: ['EM_OPERACAO'] },
    { nome: 'Instalado, não comissionado', cor: 'var(--acc)', codigos: ['INSTALADO_NAO_COMISSIONADO'] },
    { nome: 'Em estoque', cor: 'var(--ink3)', codigos: ['EM_ESTOQUE'] },
    { nome: 'Com defeito / manutenção', cor: 'var(--bad)', codigos: ['COM_DEFEITO', 'AGUARDANDO_MANUTENCAO', 'EM_MANUTENCAO'] },
    { nome: 'Baixado / retirado / substituído', cor: 'var(--ink2)', codigos: ['BAIXADO', 'RETIRADO', 'SUBSTITUIDO'] },
  ];
  const segVisaoGeral = BALDES_STATUS.map(b => ({ nome: b.nome, cor: b.cor, n: eq.filter(e => b.codigos.includes(e.status_codigo)).length }));

  // Documentação técnica: separado por tipo de documento (FD = atuador/redutor, Databook = válvula),
  // pra não misturar os dois num total só e dar pra ver qual dos dois está atrasado.
  const segPorDoc = (docTipo) => {
    const elegiveis = eq.filter(e => DOC_TECNICO_POR_TIPO[e.tipo_codigo] === docTipo);
    return [
      { nome: 'Recebido', cor: 'var(--ok)', n: elegiveis.filter(e => e.doc_tecnico_status === 'recebido').length },
      { nome: 'Parcial', cor: 'var(--warn)', n: elegiveis.filter(e => e.doc_tecnico_status === 'parcial').length },
      { nome: 'Pendente', cor: 'var(--bad)', n: elegiveis.filter(e => (e.doc_tecnico_status || 'pendente') === 'pendente').length },
    ];
  };
  const segDocFD = segPorDoc('FD');
  const segDocDatabook = segPorDoc('DATABOOK');

  // Progresso por galeria, em barras (mesmo cálculo do bloco "Galerias" abaixo).
  const galeriasResumo = galerias.map(g => ({ g, r: resumoPos(pos.filter(p => p.galeria === g)) }));
  const barrasGalerias = barrasHoriz(galeriasResumo.map(x => ({
    rotulo: `Galeria ${x.g}`, pct: x.r.pct, href: `#/g/${encodeURIComponent(x.g)}`,
    cor: x.r.defeito ? 'var(--bad)' : (x.r.pct === 100 ? 'var(--ok)' : 'var(--warn)'),
    detalhe: `${x.r.inst} de ${x.r.prev} peças${x.r.defeito ? ` · ${x.r.defeito} com defeito` : ''}`,
  })));

  // Ocorrências nos últimos 6 meses (abertas pela data do fato, encerradas pela data de encerramento).
  let colunasOcorrencias = '';
  try {
    const ocs = ocsDaObra(await carregarOcorrenciasResumo());
    const meses = ultimosMeses(6);
    const porMes = meses.map(m => ({
      rotulo: m.rotulo,
      abertas: ocs.filter(o => (o.data_ocorrencia || '').slice(0, 7) === m.chave).length,
      encerradas: ocs.filter(o => (o.encerrada_em || '').slice(0, 7) === m.chave).length,
    }));
    colunasOcorrencias = colunasMes(porMes);
    S.indicadores = { obra: S.obraAtual?.nome, segVisaoGeral, segDocFD, segDocDatabook, galeriasResumo, porMes };
  } catch (e) {
    // sem conexão ou falha pontual: gráfico de ocorrências não aparece, mas o resto segue
    S.indicadores = { obra: S.obraAtual?.nome, segVisaoGeral, segDocFD, segDocDatabook, galeriasResumo, porMes: null };
  }

  return moldura('painel', `
    <h1>Painel</h1><div class="sub">${pos.length} posições · ${r.inst} de ${r.prev} peças instaladas (${r.pct}%)</div>
    <h2>Instalação</h2>
    <div class="kpis">
      ${kpi(v.inst, v.prev, 'Válvulas')}${kpi(a.inst, a.prev, 'Atuadores')}${kpi(rd.inst, rd.prev, 'Redutores')}
    </div>
    <div class="${temAtencao ? 'painel-atencao' : ''}">
      <h2>Atenção</h2>
      <div class="kpis">
        ${kpi(defeito.length, null, 'Com defeito / aguardando manutenção', defeito.length ? 'alerta' : '')}
        ${kpi(semSn.length, null, 'Peças com SN pendente', semSn.length ? 'aviso' : '')}
        ${kpi(estoque.length, null, 'Peças fora de posição (estoque)')}
        <a href="#/ocorrencias" style="color:inherit;text-decoration:none;display:block">${kpi(S.ocAbertas ?? 0, null, 'Ocorrências abertas', S.ocAbertas ? 'aviso' : '')}</a>
        <a href="#/documentacao" style="color:inherit;text-decoration:none;display:block">${kpi(docPendente, null, 'Doc. técnica pendente/parcial', docPendente ? 'aviso' : '')}</a>
      </div>
      ${defeito.length ? `<div class="sub" style="margin-top:10px">Peças com defeito / aguardando manutenção, por local:</div>
      ${gruposDefeito.map(g => `
        <details${defeitoPorGaleria[g].length <= 5 ? ' open' : ''}>
          <summary class="nivel"><span class="seta">▸</span>${g === 'Com defeito, sem posição' ? g : 'Galeria ' + esc(g)} · ${defeitoPorGaleria[g].length} peça(s)</summary>
          <div class="lista">${defeitoPorGaleria[g].map(linhaEquip).join('')}</div>
        </details>`).join('')}` : ''}
    </div>
    <div class="linha"><h2>Indicadores</h2><span class="esp"></span>
      <button class="bt peq" data-export-indicadores title="Gera uma imagem com os gráficos, pronta pra mandar no WhatsApp">📷 Exportar indicadores</button>
      ${pode() ? '<a class="bt peq" href="#/raiox">🩺 Raio-X de integridade</a>' : ''}</div>
    <div class="grafico-grid">
      <div class="grafico-card"><h3>Visão geral</h3>${donut(segVisaoGeral, 'peças')}</div>
      <div class="grafico-card"><h3>FD (atuador/redutor)</h3>${donut(segDocFD, 'peças')}</div>
      <div class="grafico-card"><h3>Databook (válvula)</h3>${donut(segDocDatabook, 'peças')}</div>
      <div class="grafico-card"><h3>Progresso por galeria</h3>${barrasGalerias}</div>
      ${colunasOcorrencias ? `<div class="grafico-card"><h3>Ocorrências nos últimos 6 meses</h3>${colunasOcorrencias}</div>` : ''}
    </div>
    <div class="linha"><h2>${obraFlatUnidade() ? rotuloUnidade(true) : 'Galerias'}</h2><span class="esp"></span><a class="bt peq" href="#/mapa">🗺️ Mapa da obra</a></div>
    <div class="grade">${obraFlatUnidade()
      ? [...new Set(pos.map(p => p.filtro_numero))].sort((a,b) => a - b).map(n => {
          const pf = pos.filter(p => p.filtro_numero === n); const rf = resumoPos(pf);
          const g = pf[0].galeria;
          return `<a class="bloco" href="#/f/${esc(g)}/${n}"><div class="t">${esc(rotuloUnidade(false))} ${String(n).padStart(2,'0')}</div>
            <div class="m">${rf.inst} de ${rf.prev} peças · ${rf.pct}%</div>${barra(rf.pct)}
            <div class="tags">${rf.defeito ? `<span class="tg bad">${rf.defeito} com defeito</span>` : ''}${rf.semSn ? `<span class="tg warn">${rf.semSn} sem SN</span>` : ''}</div></a>`;
        }).join('')
      : galerias.map(g => {
      const rg = resumoPos(pos.filter(p => p.galeria === g));
      return `<a class="bloco" href="#/g/${esc(g)}"><div class="t">Galeria ${esc(g)}</div>
        <div class="m">${rg.inst} de ${rg.prev} peças · ${rg.pct}%</div>${barra(rg.pct)}
        <div class="tags">${rg.defeito ? `<span class="tg bad">${rg.defeito} com defeito</span>` : ''}${rg.semSn ? `<span class="tg warn">${rg.semSn} sem SN</span>` : ''}</div></a>`;
    }).join('')}</div>`);
}

function opcoesModelo(tipo, fabricanteId, atualId) {
  const ms = (S.ref.modelos || []).filter(m => m.tipo_codigo === tipo && m.fabricante_id === fabricanteId);
  return `<option value="">A confirmar</option>` + ms.map(m => `<option value="${m.id}" ${m.id === atualId ? 'selected' : ''}>${esc(m.nome)}</option>`).join('');
}
function locaisConhecidos() {
  const padrao = ['Almoxarifado', 'Tenda 1269', 'Pipe Shop', 'Coester (assistência)'];
  return [...new Set([...padrao, ...(S.equip || []).map(e => e.local_armazenamento).filter(Boolean)])].sort((a, b) => a.localeCompare(b));
}
const campoLocal = (nome, rot, valor = '') => `<div class="campo"><label>${rot}</label><input name="${nome}" list="locais" value="${esc(valor)}" placeholder="Ex.: Tenda 1269, Pipe Shop, Coester">
  <datalist id="locais">${locaisConhecidos().map(l => `<option value="${esc(l)}">`).join('')}</datalist></div>`;
async function gravarLocal(id, local) {
  if (!local) return;
  await q(sb.from('equipamentos').update({ local_armazenamento: local }).eq('id', id).select('id').single());
}
function linhaEquip(e) {
  const local = e.tag_local ? `${esc(e.tag_local)} · ${esc(e.posicao_descricao || '')}` : 'Fora de posição' + (e.local_armazenamento ? ` · 📍 <b>${esc(e.local_armazenamento)}</b>` : '');
  const cor = TIPO_COR[e.tipo_codigo] || TIPO_COR.OUTRO, ico = TIPO_ICONE[e.tipo_codigo] || TIPO_ICONE.OUTRO;
  return `<a class="li" href="#/e/${e.id}" style="--tc:${cor}">
    <div style="min-width:0;flex:1">
      <div><b class="mono">${esc(e.tag_rastreio)}</b> · <span class="tipo-ico">${ico}</span>${esc(tipoNome(e.tipo_codigo))} · ${esc(e.fabricante)}</div>
      <div class="sub">SN ${e.numero_serie ? `<b class="mono">${esc(e.numero_serie)}</b>` : '<span class="tg warn">pendente</span>'} · ${local}</div>
      ${filtroBusca === 'conferir' && (e.sn_observacao || /^CONFERIR/.test(e.observacoes || '')) ? `<div class="sub" style="color:#92400e">${esc(!e.numero_serie ? e.sn_observacao : e.observacoes)}</div>` : ''}
    </div>${pill(e.status_codigo)}</a>`;
}
