const http = require('http');
const { WebSocketServer } = require('ws');

const MAX_POR_SALA = 8;
const salas = new Map(); // código da sala -> Set de jogadores
let proximoId = 1;

// Página de teste: abrir o endereço no navegador mostra se está no ar
const web = http.createServer((req, res) => {
  let total = 0;
  salas.forEach(s => (total += s.size));
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
  res.end(`Servidor Block Shot NO AR\nSalas abertas: ${salas.size}\nJogadores conectados: ${total}\n`);
});

const wss = new WebSocketServer({ server: web, maxPayload: 16 * 1024 });

wss.on('connection', (ws, req) => {
  const codigo = (new URL(req.url, 'http://x').searchParams.get('sala') || '').toUpperCase().slice(0, 12);
  if (!codigo) return ws.close();
  const sala = salas.get(codigo) || new Set();
  if (sala.size >= MAX_POR_SALA) return ws.close();
  salas.set(codigo, sala);
  sala.add(ws);
  ws.id = proximoId++;
  ws.vivo = true;
  console.log(`Entrou na sala ${codigo} (${sala.size}/${MAX_POR_SALA})`);

  const repassar = texto => sala.forEach(o => { if (o !== ws && o.readyState === 1) o.send(texto); });

  ws.on('pong', () => (ws.vivo = true));
  ws.on('error', () => {});
  ws.on('message', dados => repassar(JSON.stringify({ id: ws.id, d: dados.toString() })));
  ws.on('close', () => {
    sala.delete(ws);
    repassar(JSON.stringify({ saiu: true, id: ws.id }));
    if (!sala.size) salas.delete(codigo);
    console.log(`Saiu da sala ${codigo}`);
  });
});

// Derruba conexões mortas
setInterval(() => wss.clients.forEach(ws => {
  if (!ws.vivo) return ws.terminate();
  ws.vivo = false;
  ws.ping();
}), 30000);

const porta = process.env.PORT || 8080;
web.listen(porta, () => console.log('Servidor Block Shot na porta ' + porta));
