import { Platform, AppState } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { subscribeRealtimeSync } from './realtimeSync';

const LAST_NOTIF_KEY = '@citizen_last_seen_notif_id';
const PROJECT_ID = '256489d3-80f6-43a7-a5dd-2091191fba3f';

// Configure foreground banner + sound behavior across Expo SDK 54+
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

const listeners = new Set();
const firedIds = new Set();

export function subscribeCitizenNotifications(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function emitUpdate(notifications) {
  for (const cb of listeners) {
    try {
      cb(notifications);
    } catch (e) {}
  }
}

export async function setupNotificationChannelAndPermissions() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('civic_alerts', {
      name: 'Civic Live Updates',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#10B981',
      sound: 'default',
      enableVibrate: true,
      showBadge: true,
    });
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#10B981',
      sound: 'default',
    });
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  return finalStatus === 'granted';
}

export async function registerCitizenPushToken(API_URL, userToken) {
  try {
    const granted = await setupNotificationChannelAndPermissions();
    if (!granted || !Device.isDevice) return null;

    const tokenRes = await Notifications.getExpoPushTokenAsync({ projectId: PROJECT_ID });
    const pushToken = tokenRes?.data;
    if (pushToken) {
      await axios.put(
        `${API_URL}/user/push-token`,
        { pushToken },
        { headers: { Authorization: `Bearer ${userToken}` }, timeout: 8000 }
      );
    }
    return pushToken;
  } catch (err) {
    // Graceful fallback: local live stream + OS notification alerts still work even without FCM
    console.log('Expo Push Token registration skipped:', err.message);
    return null;
  }
}

async function triggerLocalPush(notif) {
  if (!notif || firedIds.has(notif.id)) return;
  firedIds.add(notif.id);

  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: notif.title || 'Civic Update',
        body: notif.message || '',
        sound: 'default',
        data: {
          notificationId: notif.id,
          reportId: notif.report_id || null,
          type: notif.type || 'general',
        },
        ...(Platform.OS === 'android' ? { channelId: 'civic_alerts' } : {}),
      },
      trigger: null, // Immediate real-time heads-up alert
    });
  } catch (e) {
    console.log('Local push display failed:', e.message);
  }
}

export function startCitizenNotificationEngine(API_URL, userToken, navigationRef) {
  if (!API_URL || !userToken) return () => {};

  let stopped = false;
  let pollTimer = null;
  let xhr = null;
  let sseReconnectTimer = null;

  registerCitizenPushToken(API_URL, userToken);

  const syncNotifications = async (isInitialSeed = false) => {
    if (stopped) return;
    try {
      const savedIdStr = await AsyncStorage.getItem(LAST_NOTIF_KEY);
      const lastSeenId = savedIdStr ? parseInt(savedIdStr, 10) : 0;

      const res = await axios.get(`${API_URL}/notifications`, {
        headers: { Authorization: `Bearer ${userToken}` },
        timeout: 8000,
      });
      const list = res.data?.notifications || [];
      emitUpdate(list);

      if (list.length === 0) return;
      const maxId = Math.max(...list.map((n) => Number(n.id) || 0));

      // On first seed when no lastSeenId stored, save baseline without re-alerting old items
      if (isInitialSeed && !savedIdStr) {
        await AsyncStorage.setItem(LAST_NOTIF_KEY, String(maxId));
        list.forEach((n) => firedIds.add(n.id));
        return;
      }

      const fresh = list
        .filter((n) => Number(n.id) > lastSeenId && !n.is_read)
        .sort((a, b) => a.id - b.id);

      for (const n of fresh) {
        await triggerLocalPush(n);
      }

      if (maxId > lastSeenId) {
        await AsyncStorage.setItem(LAST_NOTIF_KEY, String(maxId));
      }
    } catch (e) {
      // Silent retry on transient network drops
    }
  };

  syncNotifications(true);

  // Instant Supabase DB realtime listener (triggers immediately on notifications/reports DB changes)
  const unsubRealtime = subscribeRealtimeSync((evt) => {
    if (!evt?.table || evt.table === 'notifications' || evt.table === 'reports' || evt.table === '*') {
      syncNotifications(false);
    }
  });

  // Safety delta poll every 15s as network fallback if WebSockets are temporarily blocked
  pollTimer = setInterval(() => {
    syncNotifications(false);
  }, 15000);

  const appStateSub = AppState.addEventListener('change', (state) => {
    if (state === 'active' && !stopped) {
      syncNotifications(false);
    }
  });

  // Track remote Expo pushes received in foreground
  const recvSub = Notifications.addNotificationReceivedListener((notification) => {
    const id = notification?.request?.content?.data?.notificationId;
    if (id) firedIds.add(Number(id));
    syncNotifications(false);
  });

  // Navigate cleanly when user taps any notification banner
  const respSub = Notifications.addNotificationResponseReceivedListener(async (response) => {
    const data = response?.notification?.request?.content?.data || {};
    const nav = navigationRef?.current;
    if (!nav || !nav.isReady()) return;

    if (data.reportId) {
      try {
        const res = await axios.get(`${API_URL}/reports/${data.reportId}`, {
          headers: { Authorization: `Bearer ${userToken}` },
          timeout: 6000,
        });
        if (res.data?.report) {
          nav.navigate('StatusDetails', { report: res.data.report });
          return;
        }
      } catch (e) {}
    }
    nav.navigate('Notifications');
  });

  return () => {
    stopped = true;
    unsubRealtime();
    if (pollTimer) clearInterval(pollTimer);
    if (sseReconnectTimer) clearTimeout(sseReconnectTimer);
    try { xhr?.abort(); } catch (e) {}
    appStateSub?.remove();
    recvSub?.remove();
    respSub?.remove();
  };
}
