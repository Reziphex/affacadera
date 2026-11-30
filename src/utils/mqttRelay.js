/**
 * Lightweight zero-dependency MQTT 3.1.1 over Secure WebSocket (WSS) client
 * for ephemeral cross-device synchronization (retain=false, QoS 0, zero server storage).
 * Automatically fails over between public WSS brokers if one is unavailable.
 */

const DEFAULT_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function encodeRemainingLength(length) {
  const bytes = [];
  let x = length;
  do {
    let encodedByte = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) encodedByte |= 128;
    bytes.push(encodedByte);
  } while (x > 0);
  return bytes;
}

function encodeUtf8String(str) {
  const data = encoder.encode(str);
  const out = new Uint8Array(2 + data.length);
  out[0] = (data.length >> 8) & 0xff;
  out[1] = data.length & 0xff;
  out.set(data, 2);
  return out;
}

function concatBytes(parts) {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function buildConnectPacket(clientId, keepAliveSec = 30) {
  const protoName = encodeUtf8String('MQTT');
  const protoLevel = new Uint8Array([4]); // MQTT 3.1.1
  const connectFlags = new Uint8Array([0x02]); // Clean Session = 1
  const keepAlive = new Uint8Array([(keepAliveSec >> 8) & 0xff, keepAliveSec & 0xff]);
  const clientIdBytes = encodeUtf8String(clientId);

  const body = concatBytes([protoName, protoLevel, connectFlags, keepAlive, clientIdBytes]);
  const header = new Uint8Array([0x10, ...encodeRemainingLength(body.length)]);
  return concatBytes([header, body]);
}

function buildSubscribePacket(packetId, topic) {
  const pid = new Uint8Array([(packetId >> 8) & 0xff, packetId & 0xff]);
  const topicBytes = encodeUtf8String(topic);
  const qos = new Uint8Array([0x00]); // QoS 0
  const body = concatBytes([pid, topicBytes, qos]);
  const header = new Uint8Array([0x82, ...encodeRemainingLength(body.length)]);
  return concatBytes([header, body]);
}

function buildPublishPacket(topic, message) {
  const topicBytes = encodeUtf8String(topic);
  const payloadBytes = encoder.encode(message);
  const body = concatBytes([topicBytes, payloadBytes]);
  // 0x30 = PUBLISH, DUP=0, QoS=0, RETAIN=0 (zero server storage!)
  const header = new Uint8Array([0x30, ...encodeRemainingLength(body.length)]);
  return concatBytes([header, body]);
}

function buildPingReqPacket() {
  return new Uint8Array([0xc0, 0x00]);
}

function parseIncomingFrames(buf, onConnAck, onPublish) {
  const bytes = new Uint8Array(buf);
  let offset = 0;

  while (offset < bytes.length) {
    const typeAndFlags = bytes[offset++];
    const packetType = (typeAndFlags >> 4) & 0x0f;
    const qos = (typeAndFlags >> 1) & 0x03;

    // Decode variable remaining length
    let multiplier = 1;
    let remainingLen = 0;
    let digit = 0;
    do {
      if (offset >= bytes.length) return;
      digit = bytes[offset++];
      remainingLen += (digit & 127) * multiplier;
      multiplier *= 128;
    } while ((digit & 128) !== 0);

    const end = offset + remainingLen;
    if (end > bytes.length) return;

    if (packetType === 2) {
      // CONNACK
      const returnCode = bytes[offset + 1];
      if (returnCode === 0) onConnAck();
    } else if (packetType === 3) {
      // PUBLISH
      let pos = offset;
      const topicLen = (bytes[pos] << 8) | bytes[pos + 1];
      pos += 2;
      const topic = decoder.decode(bytes.subarray(pos, pos + topicLen));
      pos += topicLen;
      if (qos > 0) pos += 2; // Skip packet identifier if QoS 1/2
      const payload = decoder.decode(bytes.subarray(pos, end));
      onPublish(topic, payload);
    }

    offset = end;
  }
}

export function createMqttRelay({ topic, onOpen, onMessage, onError, brokers = DEFAULT_BROKERS }) {
  let ws = null;
  let closed = false;
  let isReady = false;
  let brokerIdx = 0;
  let pingTimer = null;
  let reconnectTimer = null;
  let connectTimeout = null;
  const pendingQueue = [];
  const clientId = `aff_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;

  const clearTimers = () => {
    if (pingTimer) {
      window.clearInterval(pingTimer);
      pingTimer = null;
    }
    if (reconnectTimer) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (connectTimeout) {
      window.clearTimeout(connectTimeout);
      connectTimeout = null;
    }
  };

  const flushQueue = () => {
    if (!isReady || !ws || ws.readyState !== WebSocket.OPEN) return;
    while (pendingQueue.length > 0) {
      const msg = pendingQueue.shift();
      try {
        ws.send(buildPublishPacket(topic, msg));
      } catch {
        pendingQueue.unshift(msg);
        break;
      }
    }
  };

  const scheduleReconnect = () => {
    if (closed) return;
    clearTimers();
    isReady = false;
    brokerIdx = (brokerIdx + 1) % brokers.length;
    reconnectTimer = window.setTimeout(() => {
      if (!closed) connect();
    }, 1400);
  };

  const connect = () => {
    if (closed) return;
    clearTimers();
    isReady = false;
    const url = brokers[brokerIdx];

    try {
      ws = new WebSocket(url, 'mqtt');
      ws.binaryType = 'arraybuffer';
    } catch {
      onError?.();
      scheduleReconnect();
      return;
    }

    connectTimeout = window.setTimeout(() => {
      if (!isReady && ws) {
        try {
          ws.close();
        } catch {
          // ignore
        }
      }
    }, 6000);

    ws.onopen = () => {
      if (closed) {
        ws.close();
        return;
      }
      ws.send(buildConnectPacket(clientId, 30));
    };

    ws.onmessage = (event) => {
      if (closed || !(event.data instanceof ArrayBuffer)) return;
      parseIncomingFrames(
        event.data,
        () => {
          // CONNACK accepted -> subscribe to room topic
          if (connectTimeout) {
            window.clearTimeout(connectTimeout);
            connectTimeout = null;
          }
          isReady = true;
          ws.send(buildSubscribePacket(1, topic));
          flushQueue();
          onOpen?.(url);

          pingTimer = window.setInterval(() => {
            if (ws && ws.readyState === WebSocket.OPEN) {
              ws.send(buildPingReqPacket());
            }
          }, 25000);
        },
        (_msgTopic, payload) => {
          onMessage?.(payload);
        },
      );
    };

    ws.onerror = () => {
      onError?.();
    };

    ws.onclose = () => {
      if (!closed) {
        scheduleReconnect();
      }
    };
  };

  connect();

  return {
    publish(text) {
      if (closed) return;
      if (isReady && ws && ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(buildPublishPacket(topic, text));
          return;
        } catch {
          // Fall through to queue
        }
      }
      if (pendingQueue.length < 25) {
        pendingQueue.push(text);
      }
    },
    close() {
      closed = true;
      isReady = false;
      clearTimers();
      if (ws) {
        try {
          ws.close();
        } catch {
          // ignore
        }
        ws = null;
      }
    },
  };
}
