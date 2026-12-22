/* sw.js — Service Worker: guarda uma cópia do "esqueleto" do app (HTML, CSS, JS)
   para ele continuar abrindo mesmo sem sinal nas galerias.

   IMPORTANTE: isso só cacheia os arquivos do app em si. Os DADOS (posições,
   equipamentos, ocorrências) continuam vindo do Supabase e são guardados à
   parte, em localStorage, pelo próprio app (veja js/dados.js). Este arquivo
   não decide nada sobre dados — só sobre o app conseguir abrir offline. */

const CACHE = 'rastreio-shell-v24';

const ARQUIVOS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/estilos.css',
  './js/config.js',
  './js/utilidades.js',
  './js/dados.js',
  './js/graficos.js',
  './js/modal.js',
  './js/anexos.js',
  './js/telas-painel.js',
  './js/telas-galeria.js',
  './js/telas-equipamento.js',
  './js/ocorrencias.js',
  './js/busca-estoque.js',
  './js/documentacao.js',
  './js/raiox.js',
  './js/relatorio.js',
  './js/conta.js',
  './js/roteador.js',
  './img/icon-192.png',
  './img/icon-512.png',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
  'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
];

self.addEventListener('install', ev => {
  ev.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(ARQUIVOS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', ev => {
  ev.waitUntil(
    caches.keys()
      .then(nomes => Promise.all(nomes.filter(n => n !== CACHE).map(n => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

// Só mexe nos arquivos do próprio app (e no script do Supabase). Chamadas de
// API/dados (ex.: fbeacviripkyieonzdyb.supabase.co/rest, /auth, /storage,
// /rpc) passam direto pela rede, sem cache — dados sempre precisam ser
// buscados de verdade (ou tratados pelo fallback em localStorage do app).
self.addEventListener('fetch', ev => {
  const url = ev.request.url;
  const ehArquivoDoApp = ARQUIVOS.some(a => url.endsWith(a.replace('./', '/')) || url === a);
  if (ev.request.method !== 'GET' || !ehArquivoDoApp) return;

  // Tenta buscar da internet primeiro (sempre a versão mais nova, assim que
  // o app for atualizado). Só usa a cópia salva se não conseguir buscar —
  // é aí que entra o funcionamento sem sinal.
  //
  // IMPORTANTE: fetch(ev.request) sozinho respeita o cache HTTP comum do
  // navegador — se o arquivo foi servido antes com cabeçalho de cache longo,
  // o navegador pode devolver a cópia antiga sem nem chegar à rede, mesmo
  // com essa estratégia "network-first". Por isso recriamos o pedido com
  // cache:'reload', que força ir à rede de verdade desta vez (e ainda
  // atualiza o cache HTTP normal pra próxima).
  const pedido = new Request(ev.request, { cache: 'reload' });
  ev.respondWith(
    fetch(pedido).then(novo => {
      if (novo && novo.ok) caches.open(CACHE).then(c => c.put(ev.request, novo.clone()));
      return novo;
    }).catch(() => caches.match(ev.request))
  );
});
