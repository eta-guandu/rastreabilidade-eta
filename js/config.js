/* config.js — Configuração do Supabase, estado global e constantes de domínio. */

/* =====================================================================
   CONFIGURAÇÃO — projeto Supabase
   A chave "publishable" é pública por natureza: a proteção dos dados é
   feita pelo login + regras de segurança (RLS) do banco.
   ===================================================================== */
const SUPABASE_URL = 'https://fbeacviripkyieonzdyb.supabase.co';
const SUPABASE_KEY = 'sb_publishable_SHNlvhnVf0XT0ioIYw8FpQ_DS8F8ZXt';
const VERSAO = 'v1.2 · Conferência em campo (correção de SNs em lote)';

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

/* ---------- estado ---------- */
const S = { sessao:null, perfil:null, ref:null, posicoes:null, equip:null };
const TIPOS_ORDEM = ['VALVULA','ATUADOR','REDUTOR','SOPRADOR','OUTRO'];
const FAB_PADRAO = { VALVULA:'Interativa', ATUADOR:'Coester', REDUTOR:'Coester' };
const ROTULO_CAMPO = {
  torque_nm:'Torque (N·m)', rotacao_rpm:'Rotação (rpm)', tensao_v:'Tensão (V)', corrente_a:'Corrente (A)',
  potencia_kw:'Potência (kW)', frequencia_hz:'Frequência (Hz)', grau_protecao_ip:'Grau de proteção (IP)',
  tipo_comando:'Tipo de comando', relacao_reducao:'Relação de redução', torque_saida_nm:'Torque de saída (N·m)',
  tipo_redutor:'Tipo de redutor', tipo_valvula:'Tipo de válvula', tamanho_pol:'Tamanho (pol)', pressao_pn:'Pressão (PN)',
  material_corpo:'Material do corpo', material_disco:'Material do disco', material_vedacao:'Material da vedação',
  vazao_m3h:'Vazão (m³/h)', pressao_mbar:'Pressão (mbar)', diametro_dn:'Diâmetro (DN)'
};
const SITUACAO_SN = { PENDENTE:'Pendente (não conferido)', ILEGIVEL:'Placa ilegível', SEM_PLACA:'Sem placa (caiu/ausente)' };
/* Documentação técnica de qualidade exigida do fabricante, por tipo de peça.
   Atuador/Redutor → FD (Ficha de Dados). Válvula → Databook. Tipos fora
   deste mapa (hoje: SOPRADOR, OUTRO) não entram na tela de Documentação —
   ainda não se exige nada deles (sopradores devem passar a exigir Databook
   no futuro; é só adicionar aqui quando chegar a hora). */
const DOC_TECNICO_POR_TIPO = { ATUADOR:'FD', REDUTOR:'FD', VALVULA:'DATABOOK' };
const DOC_TECNICO_NOME = { FD:'Ficha de Dados (FD)', DATABOOK:'Databook' };
const EVENTO = {
  INSTALACAO:['Instalação','#0ea5e9'], RETIRADA:['Retirada','#78716c'], OCORRENCIA:['Ocorrência','#dc2626'],
  SUBSTITUIDO_POR:['Substituído','#57534e'], SUBSTITUIU:['Substituição','#16a34a']
};
const DEFEITO = ['COM_DEFEITO','AGUARDANDO_MANUTENCAO'];

/* Identidade visual por tipo de peça — mesma cor/ícone usados no cadastro,
   no painel e nas posições, para o olho reconhecer o tipo mais rápido. */
const TIPO_COR = { VALVULA:'#1d4ed8', ATUADOR:'#9333ea', REDUTOR:'#0d9488', SOPRADOR:'#ca8a04', OUTRO:'#64748b' };
const TIPO_ICONE = { VALVULA:'⬡', ATUADOR:'⚙', REDUTOR:'◈', SOPRADOR:'◉', OUTRO:'▪' };

/* Algumas obras não usam o modelo "galeria com vários filtros" (ex.: a obra
   usa decantadores soltos, sem agrupamento por galeria). Para essas, a
   galeria vira só um contêiner técnico no banco e a tela mostra direto a
   unidade (ex.: "Decantador"), sem o nível de galeria. Chave = código da obra. */
const ROTULOS_UNIDADE_OBRA = { '1344': { singular:'Decantador', plural:'Decantadores' } };
function rotuloUnidade(plural) {
  const r = ROTULOS_UNIDADE_OBRA[S.obraAtual?.codigo];
  if (r) return plural ? r.plural : r.singular;
  return plural ? 'Filtros' : 'Filtro';
}
function obraFlatUnidade() { return !!ROTULOS_UNIDADE_OBRA[S.obraAtual?.codigo]; }
