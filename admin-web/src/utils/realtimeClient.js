const SUPABASE_WS_URL =
  'wss://xbvvkpzuvjvjutuoixfz.supabase.co/realtime/v1/websocket?apikey=sb_publishable_EK05E44luzI8pBsfk6ClAw_xiN3h13g&vsn=1.0.0';
const TOPIC = 'realtime:civic-db-sync';

const listeners = new Set();
let ws = null;
let heartbeatTimer = null;
let reconnectTimer = null;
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

      clearTimers();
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
          const data = msg.payload?.payload || msg.payload || {};
          listeners.forEach((cb) => {
            try {
              cb(data);
            } catch {}
          });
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

/** Subscribe to instant Supabase database broadcast changes across reports, notifications, users, and staff. */
export function subscribeCivicRealtime(listener) {
  listeners.add(listener);
  connectSocket();

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      clearTimers();
      try {
        ws?.close();
      } catch {}
      ws = null;
    }
  };
}
