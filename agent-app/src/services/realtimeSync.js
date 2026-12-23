import { AppState } from 'react-native';

const SUPABASE_WS_URL =
  'wss://xbvvkpzuvjvjutuoixfz.supabase.co/realtime/v1/websocket?apikey=sb_publishable_EK05E44luzI8pBsfk6ClAw_xiN3h13g&vsn=1.0.0';
const TOPIC = 'realtime:civic-db-sync';

const listeners = new Set();
let ws = null;
let heartbeatTimer = null;
let reconnectTimer = null;
let appStateSub = null;
let reconnectAttempts = 0;
let refCounter = 1;

function clearTimers() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function notifyAll(payload) {
  listeners.forEach((cb) => {
    try {
      cb(payload);
    } catch {}
  });
}

function connectSocket() {
  if (typeof WebSocket === 'undefined' || listeners.size === 0) return;
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;

  try {
    ws = new WebSocket(SUPABASE_WS_URL);

    ws.onopen = () => {
      reconnectAttempts = 0;
      try {
        ws.send(
          JSON.stringify({
            topic: TOPIC,
            event: 'phx_join',
            payload: { config: { broadcast: { self: false, ack: false } } },
            ref: String(refCounter++),
          })
        );
      } catch {}

      if (heartbeatTimer) clearInterval(heartbeatTimer);
      heartbeatTimer = setInterval(() => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(
              JSON.stringify({
                topic: 'phoenix',
                event: 'heartbeat',
                payload: {},
                ref: String(refCounter++),
              })
            );
          } catch {}
        }
      }, 25000);
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.event === 'broadcast' && msg.topic === TOPIC) {
          notifyAll(msg.payload?.payload || msg.payload || {});
        }
      } catch {}
    };

    ws.onclose = () => {
      ws = null;
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      if (listeners.size > 0 && !reconnectTimer) {
        const delay = Math.min(15000, 2000 * Math.pow(1.5, reconnectAttempts++));
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          connectSocket();
        }, delay);
      }
    };

    ws.onerror = () => {
      try {
        ws?.close();
      } catch {}
    };
  } catch {}
}

function ensureAppStateListener() {
  if (appStateSub) return;
  appStateSub = AppState.addEventListener('change', (state) => {
    if (state === 'active' && listeners.size > 0) {
      connectSocket();
      notifyAll({ table: '*', op: 'RESUME', ts: Math.floor(Date.now() / 1000) });
    }
  });
}

/** Subscribe to real-time Supabase database broadcast changes over WebSocket. */
export function subscribeRealtimeSync(listener) {
  listeners.add(listener);
  ensureAppStateListener();
  connectSocket();

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      clearTimers();
      try {
        appStateSub?.remove();
      } catch {}
      appStateSub = null;
      try {
        ws?.close();
      } catch {}
      ws = null;
    }
  };
}
