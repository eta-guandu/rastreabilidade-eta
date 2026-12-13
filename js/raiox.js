/* raiox.js — "Raio-X de integridade dos dados": varre a base procurando inconsistências
   que o banco não impede sozinho (coisas que só fazem sentido olhar com juízo humano),
   pra não depender só de reconciliação manual com planilha. Tudo calculado no navegador,
   em cima dos mesmos dados que o Painel já carrega. */

function linhaProblema(p) {
  const e = p.e;
  const cor = TIPO_COR[e.tipo_codigo] || TIPO_COR.OUTRO, ico = TIPO_ICONE[e.tipo_codigo] || TIPO_ICONE.OUTRO;
  return `<a class="li" href="${e.id ? '#/e/' + e.id : '#/raiox'}" style="--tc:${cor}">
    <div style="min-width:0;flex:1">
      <div><b class="mono">${esc(e.tag_rastreio || '—')}</b> · <span class="tipo-ico">${ico}</span>${esc(e.tipo_nome || '')}${e.fabricante ? ' · ' + esc(e.fabricante) : ''}</div>
      <div class="sub">SN ${e.numero_serie ? `<b class="mono">${esc(e.numero_serie)}</b>` : '<span class="tg warn">pendente</span>'}${e.galeria ? ` · Galeria ${esc(e.galeria)}` : ''}</div>
      <div class="sub" style="color:#92400e">${esc(p.detalhe)}</div>
    </div></a>`;
}

async function telaRaioX() {
  if (!pode()) return moldura('raiox', '<div class="vazio">Você não tem permissão para ver esta tela.</div>');
  const [eq, pos] = await Promise.all([carregarEquip(), carregarPosicoes()]);
  const problemas = [];

  // A — status "com defeito"/"aguardando manutenção" não exige posição vazia por regra do
  // banco (de propósito, pra não travar o cadastro), então pode ficar desatualizado em
  // silêncio: a peça continua "instalada" numa posição mesmo marcada com defeito.
  eq.filter(e => e.posicao_id && ['COM_DEFEITO', 'AGUARDANDO_MANUTENCAO'].includes(e.status_codigo))
    .forEach(e => problemas.push({ grupo: 'Com defeito/aguardando manutenção, mas ainda consta instalada', e,
      detalhe: `Instalada em ${e.tag_local || '?'}${e.galeria ? ` (Galeria ${e.galeria})` : ''} — confira fisicamente se a peça foi mesmo retirada de lá.` }));

  // B — mesmo número de série em mais de um equipamento. O banco só impede duplicidade
  // dentro do mesmo tipo+fabricante; o mesmo SN em tipos ou fabricantes diferentes passa.
  const porSn = {};
  eq.forEach(e => { if (e.numero_serie && !e.sn_pendente) (porSn[e.numero_serie] ||= []).push(e); });
  Object.entries(porSn).filter(([, l]) => l.length > 1).forEach(([sn, l]) => {
    l.forEach(e => problemas.push({ grupo: 'Número de série duplicado', e,
      detalhe: `SN ${sn} também aparece em: ${l.filter(x => x.id !== e.id).map(x => x.tag_rastreio).join(', ')}.` }));
  });

  // C — ocorrência ainda aberta numa peça que já saiu de circulação.
  eq.filter(e => Number(e.ocorrencias_abertas || 0) > 0 && ['BAIXADO', 'RETIRADO', 'SUBSTITUIDO'].includes(e.status_codigo))
    .forEach(e => problemas.push({ grupo: 'Ocorrência aberta em peça fora de uso', e,
      detalhe: `Status "${e.status_nome || e.status_codigo}" com ${e.ocorrencias_abertas} ocorrência(s) ainda aberta(s).` }));

  // D — peça instalada num tipo que a posição nem prevê (sinal de registro manual torto).
  eq.filter(e => e.posicao_id).forEach(e => {
    const p = pos.find(x => x.posicao_id === e.posicao_id);
    if (p && !p.tipos_previstos.includes(e.tipo_codigo)) {
      problemas.push({ grupo: 'Tipo instalado não previsto na posição', e,
        detalhe: `A posição ${p.tag_local} só prevê: ${p.tipos_previstos.map(tipoNome).join(', ')}.` });
    }
  });

  // E — posição marcada como inativa mas ainda com peça instalada nela.
  pos.filter(p => p.ativa === false).forEach(p => {
    ['valvula', 'atuador', 'redutor'].forEach(k => {
      if (p[k + '_id']) problemas.push({ grupo: 'Posição inativa com peça instalada', e: {
        id: p[k + '_id'], tag_rastreio: p[k + '_tag'], numero_serie: p[k + '_sn'],
        tipo_codigo: k.toUpperCase(), tipo_nome: tipoNome(k.toUpperCase()), galeria: p.galeria, tag_local: p.tag_local,
      }, detalhe: `A posição ${p.tag_local} está marcada como inativa, mas tem ${tipoNome(k.toUpperCase())} instalado.` });
    });
  });

  const grupos = [...new Set(problemas.map(p => p.grupo))];
  return moldura('raiox', `
    <div class="trilha"><a href="#/">Painel</a> › Raio-X de integridade</div>
    <h1>🩺 Raio-X de integridade dos dados</h1>
    <div class="sub">${problemas.length
      ? `${problemas.length} possível(eis) inconsistência(s) encontrada(s) nas checagens abaixo — revise com calma, nem toda sinalização é um erro de verdade (às vezes é só uma conferência física pendente).`
      : 'Nenhuma inconsistência encontrada nas checagens de hoje. 🎉'}</div>
    ${grupos.map(g => {
      const lista = problemas.filter(p => p.grupo === g);
      return `<details${lista.length <= 5 ? ' open' : ''}>
        <summary class="nivel"><span class="seta">▸</span>${esc(g)} · ${lista.length}</summary>
        <div class="lista">${lista.map(linhaProblema).join('')}</div>
      </details>`;
    }).join('')}`);
}
