/* roteador.js — Roteador de telas (hash routing), listeners globais de eventos e bootstrap do app. */

/* =====================================================================
   ROTEADOR E EVENTOS
   ===================================================================== */
let equipAtual = null;
async function rotear() {
  if (S.redefinindoSenha) return;
  if (!S.sessao) return telaLogin();
  const [rota] = location.hash.replace(/^#/, '').split('?');
  const partes = rota.split('/').filter(Boolean);
  const app = $('#app');
  if (!app.querySelector('main')) app.innerHTML = '<div class="carregando">Carregando…</div>';
  else app.querySelector('main').innerHTML = '<div class="carregando">Carregando…</div>';
  try {
    let html;
    equipAtual = null;
    if (!partes.length) html = await telaPainel();
    else if (partes[0] === 'mapa') html = await telaMapa();
    else if (partes[0] === 'raiox') html = await telaRaioX();
    else if (partes[0] === 'importar') html = await telaImportar();
    else if (partes[0] === 'g') html = await telaGaleria(decodeURIComponent(partes[1] || 'A'));
    else if (partes[0] === 'f') html = await telaFiltro(decodeURIComponent(partes[1]), partes[2]);
    else if (partes[0] === 'e') html = await telaEquip(partes[1]);
    else if (partes[0] === 'busca') html = await telaBusca();
    else if (partes[0] === 'estoque') html = await telaEstoque();
    else if (partes[0] === 'documentacao') html = await telaDocumentacao();
    else if (partes[0] === 'conta') html = await telaConta();
    else if (partes[0] === 'relatorio') html = await telaRelatorio();
    else if (partes[0] === 'ocorrencias') html = await telaOcorrencias();
    else html = await telaPainel();
    app.innerHTML = html;
    window.scrollTo(0, 0);
    atualizarAvisoOffline();
  } catch (e) {
    console.error(e);
    if (/JWT|session|token/i.test(e.message || '')) { S.sessao = null; return telaLogin('Sua sessão expirou. Entre novamente.'); }
    if (semConexao(e)) {
      app.innerHTML = moldura('', `<div class="erro">Esta tela precisa de conexão e não está disponível offline no momento.</div><a class="bt" href="#/">Voltar ao painel</a>`);
    } else {
      app.innerHTML = moldura('', `<div class="erro">Não foi possível carregar: ${esc(msgErro(e))}</div><button class="bt" onclick="rotear()">Tentar de novo</button>`);
    }
    atualizarAvisoOffline();
  }
}

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-ir],[data-registrar],[data-acao],[data-chip],[data-receber],[data-senha],[data-sair],[data-pdf],[data-csv],[data-assin-padrao],[data-nome],[data-oc-foto],[data-oc-encerrar],[data-oc-data],[data-backup],[data-novo-tipo],[data-novo-modelo],[data-conferir],[data-importar-massa],[data-doc-chip],[data-doc-marcar],[data-doc-cobranca],[data-doc-nota],[data-doc-sharepoint],[data-doc-sharepoint-lote],[data-export-indicadores],[data-imp-cancelar],[data-imp-aplicar]');
  if (!t) return;
  if ('pdf' in t.dataset) return window.print();
  if ('exportIndicadores' in t.dataset) return exportarIndicadoresPNG();
  if ('impCancelar' in t.dataset) { IMP = null; return rotear(); }
  if ('impAplicar' in t.dataset) { if (!confirm('Aplicar as alterações selecionadas?')) return; return aplicarImportacao(); }
  if ('importarMassa' in t.dataset) return abrirImportacaoMassa();
  if (t.dataset.ocFoto) { ev.preventDefault(); return abrirAnexar(equipAtual, t.dataset.ocFoto); }
  if (t.dataset.ocData) { ev.preventDefault(); return abrirDataOcorrencia((S.ocsAtual || []).find(o => o.id === t.dataset.ocData)); }
  if (t.dataset.ocEncerrar) { ev.preventDefault(); return abrirEncerrar((S.ocsAtual || []).find(o => o.id === t.dataset.ocEncerrar)); }
  if ('backup' in t.dataset) return baixarBackup(t);
  if ('novoTipo' in t.dataset) return novoTipoOcorrencia();
  if ('novoModelo' in t.dataset) return novoModelo();
  if (t.dataset.conferir) { const [cg, cn] = t.dataset.conferir.split('|'); return abrirConferencia(cg, cn); }
  if (t.dataset.docChip) { const [k, v] = t.dataset.docChip.split('|'); filtroDoc[k] = v || ''; return rotear(); }
  if ('docMarcar' in t.dataset) return abrirMarcarDocTecnico([...selecaoDoc]);
  if (t.dataset.docSharepoint) return alternarSharepoint(t.dataset.docSharepoint);
  if ('docSharepointLote' in t.dataset) return marcarSharepoint([...selecaoDoc]);
  if (t.dataset.docNota) {
    const [fabricante, docTipo] = t.dataset.docNota.split('|');
    const notas = await carregarDocNotas();
    return abrirNotaDoc(fabricante, docTipo, notas[fabricante + '||' + docTipo]?.nota);
  }
  if (t.dataset.docCobranca) {
    const [fabricante, docTipo] = t.dataset.docCobranca.split('|');
    const eqTudo = equipDaObra(await carregarEquip());
    const pendentes = eqTudo.filter(e => DOC_TECNICO_POR_TIPO[e.tipo_codigo] === docTipo && e.fabricante === fabricante && (e.doc_tecnico_status || 'pendente') !== 'recebido');
    return abrirCobranca(fabricante, docTipo, pendentes);
  }
  if ('nome' in t.dataset) return modal('Alterar meu nome', `<div data-erro></div>
      <div class="info">É o nome que aparece nos relatórios, nas instalações e no histórico de alterações.</div>
      <div class="campo"><label>Nome</label><input name="nome" value="${esc(S.perfil.nome)}" maxlength="80" required placeholder="Ex.: Eduardo Fernandes"></div>`,
      'Salvar', async form => {
        await q(sb.rpc('atualizar_meu_nome', { p_nome: new FormData(form).get('nome').trim() }));
        await carregarRef(); toast('Nome atualizado.'); return true;
      });
  if ('assinPadrao' in t.dataset) { salvarAssinaturas(ASSIN_PADRAO.map(x => ({ ...x }))); return rotear(); }
  if ('csv' in t.dataset) return exportarCSV();
  if (t.dataset.ir) location.hash = t.dataset.ir;
  else if (t.dataset.registrar) abrirRegistrar(t.dataset.registrar).catch(e => toast(msgErro(e)));
  else if (t.dataset.acao && equipAtual) {
    if (t.dataset.acao === 'ocorrencia') abrirOcorrencia(equipAtual).catch(e => toast(msgErro(e)));
    else if (t.dataset.acao === 'substituir') abrirSubstituir(equipAtual).catch(e => toast(msgErro(e)));
    else if (t.dataset.acao === 'anexar') abrirAnexar(equipAtual);
    else acoesEquip(t.dataset.acao, equipAtual);
  }
  else if (t.dataset.chip) { filtroBusca = t.dataset.chip; rotear(); }
  else if ('receber' in t.dataset) abrirReceber();
  else if ('sair' in t.dataset) { await sb.auth.signOut(); S.sessao = null; invalidar(); location.hash = '#/'; telaLogin(); }
  else if ('senha' in t.dataset) modal('Trocar minha senha', `<div data-erro></div>
      <div class="campo"><label>Nova senha (mínimo 8 caracteres)</label><input type="password" name="s1" required autocomplete="new-password"></div>
      <div class="campo"><label>Repita a nova senha</label><input type="password" name="s2" required autocomplete="new-password"></div>`,
      'Trocar', async (form, erro) => {
        const f = new FormData(form);
        if (f.get('s1').length < 8) return erro('A senha deve ter pelo menos 8 caracteres.');
        if (f.get('s1') !== f.get('s2')) return erro('As senhas não conferem.');
        const { error } = await sb.auth.updateUser({ password: f.get('s1') }); if (error) throw error;
        toast('Senha alterada.'); return true;
      });
});
document.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.dataset?.ir) location.hash = ev.target.dataset.ir; });
document.addEventListener('input', ev => {
  if (ev.target.matches('[data-doc-busca]')) {
    filtroDoc.busca = ev.target.value;
    const termo = ev.target.value.trim().toLowerCase();
    const wrap = document.querySelector('[data-doc-grupos]'); if (!wrap) return;
    let algumVisivel = false;
    wrap.querySelectorAll('[data-grupo-doc]').forEach(grp => {
      let algumNoGrupo = false;
      grp.querySelectorAll('.li[data-busca]').forEach(li => {
        const ok = !termo || li.dataset.busca.includes(termo);
        li.classList.toggle('hide', !ok);
        if (ok) algumNoGrupo = true;
      });
      grp.classList.toggle('hide', !algumNoGrupo);
      if (algumNoGrupo) algumVisivel = true;
    });
    const semResultado = wrap.querySelector('[data-doc-busca-vazio]');
    if (semResultado) semResultado.classList.toggle('hide', !termo || algumVisivel);
    return;
  }
  if (ev.target.matches('[data-emitido]')) {
    try { localStorage.setItem('rastreio_emitido_por', ev.target.value); } catch (e) {}
    const el = document.querySelector('[data-emitido-pdf]'); if (el) el.textContent = emitidoPor();
    return;
  }
  const a = ev.target.closest('[data-assin]'); if (!a) return;
  const lista = assinaturas(); lista[Number(a.dataset.assin)][a.dataset.campo] = a.value; salvarAssinaturas(lista);
  const n = lista.filter(x => x.cargo.trim()).length;
  const sum = document.querySelector('.assin-ed summary'); if (sum) sum.textContent = `Assinaturas do PDF (${n})`;
  const bloco = document.querySelector('.so-impressao.assin');
  const html = lista.filter(x => x.cargo.trim()).map(x => `<div>${x.nome.trim() ? `<b>${esc(x.nome)}</b>` : '<b>&nbsp;</b>'}${esc(x.cargo)}<div class="dt">Data: ____/____/______</div></div>`).join('');
  if (bloco) { bloco.innerHTML = html; bloco.style.setProperty('--n', n); bloco.classList.toggle('hide', !n); }
  else if (n) { const wrap = document.querySelector('.rel-wrap'); if (wrap) wrap.insertAdjacentHTML('afterend', `<div class="so-impressao assin" style="--n:${n}">${html}</div>`); }
});
document.addEventListener('toggle', ev => { if (ev.target.classList?.contains('assin-ed')) S.assinAberto = ev.target.open; }, true);
document.addEventListener('change', async ev => {
  const obraSel = ev.target.closest('[data-obra-sel]');
  if (obraSel) { trocarObra(obraSel.value); return; }
  if ('impArquivo' in ev.target.dataset) {
    const arquivo = ev.target.files[0]; if (!arquivo) return;
    try {
      const { linhas } = await processarArquivoImportacao(arquivo);
      IMP = { linhas, nomeArquivo: arquivo.name, tipoPadrao: '', fabPadrao: '', statusMapa: {}, selecionados: new Set() };
      const calc = calcularAcoesImportacao();
      calc.forEach((l, i) => { if (l.acao === 'novo' || l.acao === 'diverge') IMP.selecionados.add(i); });
    } catch (e) { toast(msgErro(e), 6000); }
    return rotear();
  }
  if ('impTipoPadrao' in ev.target.dataset) { IMP.tipoPadrao = ev.target.value; return rotear(); }
  if ('impFabPadrao' in ev.target.dataset) { IMP.fabPadrao = ev.target.value; return rotear(); }
  if (ev.target.dataset.impStatusMapa !== undefined) { IMP.statusMapa[ev.target.dataset.impStatusMapa] = ev.target.value || null; return rotear(); }
  if (ev.target.dataset.impCheck !== undefined) {
    const i = Number(ev.target.dataset.impCheck);
    ev.target.checked ? IMP.selecionados.add(i) : IMP.selecionados.delete(i);
    return rotear();
  }
  if (ev.target.dataset.filtroPrevisao !== undefined) {
    const id = ev.target.dataset.filtroPrevisao; if (!id) { toast('Filtro sem identificação, não deu pra salvar.'); return; }
    try { await q(sb.from('filtros').update({ data_prevista_conclusao: ev.target.value || null }).eq('id', id).select('id').single()); S.posicoes = null; toast('Previsão de conclusão atualizada.'); }
    catch (e) { toast(msgErro(e)); }
    return rotear();
  }
  if ('docCheck' in ev.target.dataset) { ev.target.checked ? selecaoDoc.add(ev.target.value) : selecaoDoc.delete(ev.target.value); return rotear(); }
  if ('docSelTodos' in ev.target.dataset) {
    const caixas = [...document.querySelectorAll('[data-doc-check]')];
    caixas.forEach(c => { ev.target.checked ? selecaoDoc.add(c.value) : selecaoDoc.delete(c.value); });
    return rotear();
  }
  const of = ev.target.closest('[data-ocf]');
  if (of) { const u = new URLSearchParams(location.hash.split('?')[1] || ''); if (of.value) u.set(of.dataset.ocf, of.value); else u.delete(of.dataset.ocf);
    location.hash = '#/ocorrencias?' + u.toString(); return; }
  const tpo = ev.target.closest('[data-tipo-ativo]');
  if (tpo) { try { await q(sb.from('tipos_ocorrencia').update({ ativo: tpo.checked }).eq('codigo', tpo.dataset.tipoAtivo).select('codigo').single()); S.tiposOc = null; toast(tpo.checked ? 'Tipo ativado.' : 'Tipo desativado (continua nas ocorrências antigas).'); }
    catch (e) { toast(msgErro(e)); rotear(); } return; }
  const rf = ev.target.closest('[data-relf]');
  if (rf) {
    const pr = parametrosRel(); pr[rf.dataset.relf] = rf.value;
    if (rf.dataset.relf === 'modo') pr.sit = '';
    if (rf.dataset.relf === 'g') pr.f = '';
    const u = new URLSearchParams(Object.entries(pr).filter(([, v]) => v));
    location.hash = '#/relatorio?' + u.toString(); return;
  }
  const s = ev.target.closest('[data-papel]'); if (!s) return;
  try { await q(sb.from('perfis').update({ papel: s.value }).eq('user_id', s.dataset.papel).select('user_id').single()); toast('Papel atualizado.'); }
  catch (e) { toast(msgErro(e)); rotear(); }
});
document.addEventListener('submit', ev => {
  if (ev.target.id !== 'fbusca') return;
  ev.preventDefault(); const v = new FormData(ev.target).get('q').trim();
  const novo = '#/busca' + (v ? '?q=' + encodeURIComponent(v) : '');
  if (location.hash === novo) rotear(); else location.hash = novo;
});
window.addEventListener('hashchange', rotear);

async function iniciar() {
  try { await carregarRef(); } catch (e) { return telaLogin('Erro ao carregar dados: ' + msgErro(e)); }
  rotear();
}

/* ---------- aviso de modo offline ----------
   Mostra a faixa no topo quando os dados em tela vieram do cache local (sem
   conexão no momento do carregamento) ou quando o navegador está sem rede
   agora mesmo. Nunca libera cadastro/edição — isso continua exigindo rede. */
function atualizarAvisoOffline() {
  const el = document.getElementById('offline-aviso');
  if (!el) return;
  if (S.offline) {
    const qdo = S.offlineDesde ? new Date(S.offlineDesde).toLocaleString('pt-BR') : '';
    el.textContent = `Sem conexão — mostrando dados salvos${qdo ? ' em ' + qdo : ''}. Cadastros e edições exigem conexão.`;
    el.classList.remove('hide');
  } else if (!navigator.onLine) {
    el.textContent = 'Sem conexão no momento — mostrando os últimos dados carregados. Cadastros e edições exigem conexão.';
    el.classList.remove('hide');
  } else {
    el.classList.add('hide');
  }
}
window.addEventListener('offline', atualizarAvisoOffline);
window.addEventListener('online', async () => {
  if (S.offline) {
    try {
      invalidar();
      await carregarRef();
      await Promise.all([carregarPosicoes(true), carregarEquip(true)]);
      toast('Conexão restabelecida — dados atualizados.');
      rotear();
    } catch (e) { /* ainda sem conexão de fato (falso positivo do navegador): mantém como está */ }
  }
  atualizarAvisoOffline();
});

/* O listener precisa existir ANTES da primeira checagem de sessão: é assim que
   pegamos o evento PASSWORD_RECOVERY disparado quando alguém chega pelo link
   de "esqueci minha senha" (o Supabase já cria uma sessão temporária, só para
   isso — não deixamos isso virar um login normal, mostramos a tela de nova senha). */
sb.auth.onAuthStateChange((ev, sessao) => {
  if (ev === 'PASSWORD_RECOVERY') { S.sessao = sessao; S.redefinindoSenha = true; telaRedefinirSenha(); return; }
  if (ev === 'SIGNED_OUT') { S.sessao = null; } else if (sessao) S.sessao = sessao;
});
(async () => {
  const { data } = await sb.auth.getSession();
  if (S.redefinindoSenha) return;
  S.sessao = data.session;
  if (S.sessao) iniciar(); else telaLogin();
})();
