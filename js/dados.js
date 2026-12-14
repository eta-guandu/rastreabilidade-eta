/* dados.js — Camada de acesso a dados: carrega e invalida o cache em memória (S). */

/* ---------- cache local (uso offline nas galerias) ----------
   Guarda uma cópia dos últimos dados carregados no localStorage do navegador.
   Só serve pra CONSULTA sem sinal — nenhuma escrita (cadastro, edição) é
   permitida offline; o app deixa isso claro com o aviso no topo da tela. */
const CHAVE_OFFLINE = 'rastreio_offline_v1';
const semConexao = e => /Failed to fetch|NetworkError|Load failed/i.test((e && (e.message || e.error_description)) || '');
function salvarCacheOffline() {
  if (!S.ref || !S.posicoes || !S.equip) return; // só salva quando já tem o essencial completo
  try {
    localStorage.setItem(CHAVE_OFFLINE, JSON.stringify({
      ref: S.ref, perfil: S.perfil, posicoes: S.posicoes, equip: S.equip,
      salvo_em: new Date().toISOString(),
    }));
  } catch (e) { /* localStorage cheio/indisponível: segue sem cache, não quebra o app */ }
}
function carregarCacheOffline() {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_OFFLINE) || 'null');
    if (v && v.ref && v.posicoes && v.equip) return v;
  } catch (e) {}
  return null;
}

/* ---------- carga de dados ---------- */
async function carregarRef() {
  try {
    const [tipos, status, fabricantes, obras, perfis, modelos] = await Promise.all([
      q(sb.from('tipos_equipamento').select('*')),
      q(sb.from('status_equipamento').select('*').order('ordem')),
      q(sb.from('fabricantes').select('*').order('nome')),
      q(sb.from('obras').select('*').order('codigo')),
      q(sb.from('perfis').select('*').order('nome')),
      q(sb.from('modelos').select('*').order('nome')),
    ]);
    tipos.sort((a,b) => TIPOS_ORDEM.indexOf(a.codigo) - TIPOS_ORDEM.indexOf(b.codigo));
    S.ref = { tipos, status, fabricantes, obras, perfis, modelos };
    S.perfil = perfis.find(p => p.user_id === S.sessao.user.id) || { nome: S.sessao.user.email, papel:'leitor' };
    S.offline = false;
    escolherObraAtual(obras);
  } catch (e) {
    const cache = semConexao(e) && carregarCacheOffline();
    if (!cache) throw e;
    S.ref = cache.ref; S.perfil = cache.perfil; S.equip = cache.equip;
    S.offline = true; S.offlineDesde = cache.salvo_em;
    escolherObraAtual(cache.ref.obras);
    S.posicoes = (cache.posicoes || []).filter(p => p.obra === S.obraAtual?.codigo);
  }
}

/* ---------- obra atual (multi-obra) ----------
   Hoje todo usuário pode ver qualquer obra; só escolhe com qual está
   trabalhando no momento (fica salvo no navegador, por aparelho). */
function escolherObraAtual(obras) {
  let codigoSalvo = null;
  try { codigoSalvo = localStorage.getItem('rastreio_obra_atual'); } catch (e) {}
  S.obraAtual = obras.find(o => o.codigo === codigoSalvo) || obras[0] || null;
}
function trocarObra(codigo) {
  const obra = S.ref.obras.find(o => o.codigo === codigo);
  if (!obra || obra.codigo === S.obraAtual?.codigo) return;
  S.obraAtual = obra;
  try { localStorage.setItem('rastreio_obra_atual', obra.codigo); } catch (e) {}
  invalidar();
  location.hash = '#/';
  rotear();
}

async function carregarPosicoes(forcar) {
  if (S.posicoes && !forcar) return S.posicoes;
  try {
    S.posicoes = await buscarTodos(() => sb.from('vw_posicoes').select('*')
      .eq('obra', S.obraAtual.codigo)
      .order('galeria', { ascending:true }).order('filtro_numero', { ascending:true }).order('item', { ascending:true }).order('codigo', { ascending:true }));
    salvarCacheOffline();
  } catch (e) {
    const cache = semConexao(e) && carregarCacheOffline();
    if (!cache) throw e;
    S.posicoes = (cache.posicoes || []).filter(p => p.obra === S.obraAtual?.codigo); S.offline = true; S.offlineDesde = cache.salvo_em;
  }
  return S.posicoes;
}
async function carregarEquip(forcar) {
  if (S.equip && !forcar) return S.equip;
  try {
    S.equip = await buscarTodos(() => sb.from('vw_equipamentos')
      .select('id,tag_rastreio,tipo_codigo,numero_serie,sn_pendente,situacao_sn,fabricante,modelo,status_codigo,posicao_id,tag_local,tag_consorcio,galeria,filtro,posicao_descricao,instalado_em,instalacao_data_estimada,observacoes,local_armazenamento,total_ocorrencias,ocorrencias_abertas,ocorrencias_agua,garantia_ate,nota_fiscal,obra_estoque,doc_tecnico_recebido_em,doc_tecnico_obs,doc_tecnico_status')
      .order('tag_rastreio', { ascending:true }));
    salvarCacheOffline();
  } catch (e) {
    const cache = semConexao(e) && carregarCacheOffline();
    if (!cache) throw e;
    S.equip = cache.equip; S.offline = true; S.offlineDesde = cache.salvo_em;
  }
  return S.equip;
}
function invalidar() { S.posicoes = null; S.equip = null; }

/* Resumo leve de ocorrências (só o necessário pro gráfico "por mês" do Painel).
   Sem cache/offline de propósito: é só um gráfico, se não der certo (sem
   conexão, por exemplo) o Painel segue normal sem ele. */
async function carregarOcorrenciasResumo() {
  const { data, error } = await sb.from('vw_ocorrencias').select('galeria,data_ocorrencia,situacao,encerrada_em');
  if (error) throw error;
  return data || [];
}

/* ---------- recorte por obra ----------
   Peça instalada: a obra vem da posição onde está (galeria). Peça em
   estoque: tem uma obra "dona" própria (obra_estoque, centro de custo de
   quem comprou) — se não tiver nenhuma marcada, continua aparecendo em
   qualquer obra (compatibilidade com o que já existia). */
function galeriasDaObra() { return new Set((S.posicoes || []).map(p => p.galeria)); }
function equipDaObra(eq) {
  const g = galeriasDaObra();
  return (eq || []).filter(e => e.posicao_id ? g.has(e.galeria) : (!e.obra_estoque || e.obra_estoque === S.obraAtual?.codigo));
}
function ocsDaObra(ocs) {
  const g = galeriasDaObra();
  return (ocs || []).filter(o => o.galeria ? g.has(o.galeria) : (!o.obra_estoque || o.obra_estoque === S.obraAtual?.codigo));
}

/* ---------- cálculos ---------- */
function resumoPos(lista) {
  let prev = 0, inst = 0, defeito = 0, semSn = 0, docPend = 0;
  for (const p of lista) {
    prev += p.tipos_previstos.length; inst += p.tipos_previstos.length - p.tipos_pendentes.length;
    for (const k of ['valvula','atuador','redutor']) {
      if (DEFEITO.includes(p[k + '_status'])) defeito++;
      if (p[k + '_id'] && DOC_TECNICO_POR_TIPO[k.toUpperCase()] && (p[k + '_doc'] || 'pendente') !== 'recebido') docPend++;
    }
    semSn += Number(p.pecas_sem_sn || 0);
  }
  const pct = prev ? Math.round(inst * 100 / prev) : 0;

  // Previsão de conclusão: compara a data prevista de cada filtro com o quanto já foi
  // instalado dele. A lista pode ser de um filtro só (tela do filtro) ou de vários
  // (galeria inteira / mapa da obra), por isso agrupa por filtro_numero antes de comparar.
  const porFiltro = {};
  for (const p of lista) {
    if (p.filtro_numero == null) continue;
    (porFiltro[p.filtro_numero] ||= { previsao: p.filtro_previsao, prev: 0, inst: 0 });
    porFiltro[p.filtro_numero].prev += p.tipos_previstos.length;
    porFiltro[p.filtro_numero].inst += p.tipos_previstos.length - p.tipos_pendentes.length;
  }
  const hoje = new Date().toISOString().slice(0, 10);
  let atrasados = 0;
  const grupos = Object.values(porFiltro);
  for (const f of grupos) {
    if (!f.previsao) continue;
    const pctF = f.prev ? Math.round(f.inst * 100 / f.prev) : 0;
    if (f.previsao < hoje && pctF < 100) atrasados++;
  }
  const previsao = grupos.length === 1 ? grupos[0].previsao : null;
  const atrasado = grupos.length === 1 && !!previsao && previsao < hoje && pct < 100;

  return { prev, inst, defeito, semSn, docPend, pct, previsao, atrasado, atrasados };
}
const barra = pct => `<div class="barra"><i style="width:${pct}%"></i></div>`;
