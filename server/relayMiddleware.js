import os from 'node:os';

const rooms = new Map();

function getLocalLanIp() {
  const nets = os.networkInterfaces();
  const candidates = [];
  for (const name of Object.keys(nets)) {
    for (const info of nets[name] || []) {
      if (info.family === 'IPv4' && !info.internal) {
        candidates.push({ name, address: info.address });
      }
    }
  }
  const preferred = candidates.find(
    (c) =>
      c.address.startsWith('192.168.') ||
      c.address.startsWith('10.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(c.address),
  );
  return preferred?.address || candidates[0]?.address || 'localhost';
}

function getRoom(loketId) {
  const id = (loketId || 'LOKET-01').trim() || 'LOKET-01';
  if (!rooms.has(id)) {
    rooms.set(id, {
      loketId: id,
      revision: 0,
      queue: [],
      activeSession: null,
      clients: new Set(),
    });
  }
  return rooms.get(id);
}

function snapshotPayload(room, eventType = 'SYNC') {
  return {
    type: 'SNAPSHOT',
    eventType,
    loketId: room.loketId,
    revision: room.revision,
    queue: room.queue,
    activeSession: room.activeSession,
  };
}

function broadcast(room, payload) {
  const wire = `data: ${JSON.stringify(payload)}\n\n`;
  for (const client of room.clients) {
    try {
      client.res.write(wire);
    } catch {
      room.clients.delete(client);
    }
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 512_000) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

export function createRelayMiddleware() {
  return async function affacaderaRelay(req, res, next) {
    const rawUrl = req.url || '/';
    if (!rawUrl.startsWith('/api/')) {
      return next();
    }

    const parsed = new URL(rawUrl, 'http://localhost');
    const pathname = parsed.pathname;

    if (req.method === 'GET' && pathname === '/api/host-info') {
      return sendJson(res, 200, {
        lanIp: getLocalLanIp(),
        ephemeral: true,
      });
    }

    if (req.method === 'GET' && pathname === '/api/relay/stream') {
      const loketId = parsed.searchParams.get('loket') || 'LOKET-01';
      const role = parsed.searchParams.get('role') || 'visitor';
      const visitorId = parsed.searchParams.get('visitorId') || '';
      const room = getRoom(loketId);

      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });

      const client = { res, role, visitorId };
      room.clients.add(client);
      res.write(`data: ${JSON.stringify(snapshotPayload(room, 'INIT'))}\n\n`);

      const heartbeat = setInterval(() => {
        try {
          res.write(': ping\n\n');
        } catch {
          clearInterval(heartbeat);
          room.clients.delete(client);
        }
      }, 15000);

      req.on('close', () => {
        clearInterval(heartbeat);
        room.clients.delete(client);
      });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/relay/action') {
      let body;
      try {
        body = await readJsonBody(req);
      } catch {
        return sendJson(res, 400, { ok: false, error: 'Invalid JSON' });
      }

      const room = getRoom(body.loketId);
      const { type } = body;

      if (type === 'VISITOR_JOIN_QUEUE') {
        const visitorId = String(body.visitorId || '').trim();
        if (!visitorId) return sendJson(res, 400, { ok: false, error: 'Missing visitorId' });

        room.queue = room.queue.filter((q) => q.visitorId !== visitorId);
        const queueNum = room.queue.length + 1;
        room.queue.push({
          visitorId,
          label: body.label || `Pengunjung #${String(queueNum).padStart(2, '0')}`,
          preferredMode: body.preferredMode === 'bisindo' ? 'bisindo' : body.preferredMode === 'typed' ? 'typed' : 'stt',
          consent: Boolean(body.consent),
          joinedAt: new Date().toISOString(),
        });
        room.revision += 1;
        const payload = snapshotPayload(room, 'NEW_VISITOR');
        broadcast(room, payload);
        return sendJson(res, 200, { ok: true, ...payload });
      }

      if (type === 'VISITOR_CANCEL_QUEUE') {
        const visitorId = String(body.visitorId || '').trim();
        room.queue = room.queue.filter((q) => q.visitorId !== visitorId);
        room.revision += 1;
        const payload = snapshotPayload(room, 'QUEUE_UPDATE');
        broadcast(room, payload);
        return sendJson(res, 200, { ok: true, ...payload });
      }

      if (type === 'STAFF_ACCEPT_VISITOR') {
        const visitorId = String(body.visitorId || '').trim();
        const entry = room.queue.find((q) => q.visitorId === visitorId);
        if (!entry) {
          return sendJson(res, 404, { ok: false, error: 'Pengunjung tidak ditemukan di antrean' });
        }

        room.queue = room.queue.filter((q) => q.visitorId !== visitorId);
        room.activeSession = {
          visitorId: entry.visitorId,
          visitorLabel: entry.label,
          step: entry.preferredMode === 'bisindo' ? 1 : 2,
          mode: entry.preferredMode,
          templateId: body.templateId || 'pangan-kesehatan',
          consent: entry.preferredMode === 'bisindo' ? false : Boolean(entry.consent),
          messages: [],
          docs: {},
          docQuestions: {},
          teach: { documents: '', next: '', discussed: false, matched: false },
          agreement: { text: '', confirmed: false },
        };
        room.revision += 1;
        const payload = snapshotPayload(room, 'SESSION_STARTED');
        broadcast(room, payload);
        return sendJson(res, 200, { ok: true, ...payload });
      }

      if (type === 'SESSION_UPDATE') {
        if (!room.activeSession) {
          return sendJson(res, 409, { ok: false, error: 'Tidak ada sesi aktif' });
        }
        const incoming = body.session || {};
        room.activeSession = {
          ...incoming,
          visitorId: room.activeSession.visitorId,
          visitorLabel: room.activeSession.visitorLabel,
        };
        room.revision += 1;
        const payload = snapshotPayload(room, 'SESSION_UPDATE');
        broadcast(room, payload);
        return sendJson(res, 200, { ok: true, ...payload });
      }

      if (type === 'PRESENCE_UPDATE') {
        const senderRole = body.senderRole === 'staff' ? 'staff' : 'visitor';
        const status = ['speaking', 'typing', 'idle'].includes(body.status) ? body.status : 'idle';
        const previewText = String(body.previewText || '').slice(0, 180);
        broadcast(room, {
          type: 'PRESENCE',
          loketId: room.loketId,
          senderRole,
          status,
          previewText,
          ts: Date.now(),
        });
        return sendJson(res, 200, { ok: true });
      }

      if (type === 'STAFF_END_SESSION') {
        if (body.senderRole !== 'staff') {
          return sendJson(res, 403, {
            ok: false,
            error: 'Hanya petugas loket yang dapat mengakhiri sesi.',
          });
        }
        const endedVisitorId = room.activeSession?.visitorId || null;
        room.activeSession = null;
        room.revision += 1;

        broadcast(room, {
          type: 'PRESENCE',
          loketId: room.loketId,
          senderRole: 'staff',
          status: 'idle',
          previewText: '',
          ts: Date.now(),
        });
        broadcast(room, {
          type: 'PRESENCE',
          loketId: room.loketId,
          senderRole: 'visitor',
          status: 'idle',
          previewText: '',
          ts: Date.now(),
        });
        broadcast(room, {
          type: 'SESSION_ENDED',
          loketId: room.loketId,
          visitorId: endedVisitorId,
          revision: room.revision,
        });
        const payload = snapshotPayload(room, 'SESSION_ENDED');
        broadcast(room, payload);
        return sendJson(res, 200, { ok: true, ...payload });
      }

      return sendJson(res, 400, { ok: false, error: `Unknown action: ${type}` });
    }

    return sendJson(res, 404, { ok: false, error: 'API endpoint not found' });
  };
}
