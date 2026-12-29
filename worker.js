import { DurableObject } from 'cloudflare:workers';

const MAX_POR_SALA = 8;

// Uma instância desta classe para cada sala
export class Sala extends DurableObject {
  async fetch() {
    const abertos = this.ctx.getWebSockets().filter(w => w.readyState === 1);
    const [cliente, servidor] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(servidor);
    if (abertos.length >= MAX_POR_SALA) servidor.close(1013, 'sala cheia');
    else servidor.serializeAttachment({ id: crypto.randomUUID() });
    return new Response(null, { status: 101, webSocket: cliente });
  }

  repassar(origem, texto) {
    for (const w of this.ctx.getWebSockets())
      if (w !== origem && w.readyState === 1 && w.deserializeAttachment()) w.send(texto);
  }

  webSocketMessage(ws, dados) {
    const eu = ws.deserializeAttachment();
    if (!eu || typeof dados !== 'string' || dados.length > 16384) return;
    this.repassar(ws, JSON.stringify({ id: eu.id, d: dados }));
  }

  webSocketClose(ws) { this.saiu(ws); try { ws.close(1000); } catch (e) {} }
  webSocketError(ws) { this.saiu(ws); }

  saiu(ws) {
    const eu = ws.deserializeAttachment();
    if (eu) this.repassar(ws, JSON.stringify({ saiu: true, id: eu.id }));
  }
}

export default {
  async fetch(req, env) {
    const sala = (new URL(req.url).searchParams.get('sala') || '').toUpperCase().slice(0, 12);
    if (req.headers.get('Upgrade') !== 'websocket')
      return new Response('Servidor Block Shot NO AR\n', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
    if (!sala) return new Response('Falta o código da sala', { status: 400 });
    return env.SALAS.get(env.SALAS.idFromName(sala)).fetch(req);
  }
};
