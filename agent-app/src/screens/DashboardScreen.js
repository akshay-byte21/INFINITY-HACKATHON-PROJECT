import React, { useState, useEffect, useContext, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  SafeAreaView,
  Platform,
  StatusBar,
  Image,
  ImageBackground,
  Modal,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AuthContext } from '../context/AuthContext';
import axios from 'axios';
import { initDatabase, cacheAssignedTasks, getCachedTasks, getPendingResolutions } from '../services/sqliteService';
import { initSyncManager, syncPendingResolutions, addSyncListener } from '../services/syncManager';
import { subscribeAgentNotifications } from '../services/notificationService';
import { subscribeRealtimeSync } from '../services/realtimeSync';

const DashboardScreen = ({ navigation }) => {
  const { userToken, agent, logout, API_URL } = useContext(AuthContext);
  const [reports, setReports] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [isOfflineLoaded, setIsOfflineLoaded] = useState(false);
  const [pendingSyncIds, setPendingSyncIds] = useState(new Set());
  const [activeFilter, setActiveFilter] = useState('All');
  const [notifications, setNotifications] = useState([]);
  const [alertsModalVisible, setAlertsModalVisible] = useState(false);

  useEffect(() => {
    initDatabase();
    if (userToken && API_URL) {
      const unsub = initSyncManager(userToken, API_URL);
      syncPendingResolutions(userToken, API_URL);
      return unsub;
    }
  }, [userToken, API_URL]);

  useEffect(() => {
    const unsub = addSyncListener(async () => {
      const pending = await getPendingResolutions();
      setPendingSyncIds(new Set(pending.map((p) => p.report_id)));
    });
    return unsub;
  }, []);

  const fetchReports = useCallback(async () => {
    try {
      setRefreshing(true);
      const cached = await getCachedTasks();
      if (cached && cached.length > 0) {
        setReports(cached);
      }

      const pending = await getPendingResolutions();
      setPendingSyncIds(new Set(pending.map((p) => p.report_id)));

      const res = await axios.get(`${API_URL}/agent/reports`, {
        headers: { Authorization: `Bearer ${userToken}` },
        timeout: 8000,
      });

      if (res.data) {
        setReports(res.data);
        setIsOfflineLoaded(false);
        await cacheAssignedTasks(res.data);
      }
    } catch (e) {
      const status = e.response?.status;
      if (status === 401 || status === 403 || status === 404) {
        console.log('Agent session invalid or removed, signing out cleanly');
        logout();
        return;
      }
      console.warn('Network fetch failed, serving from SQLite cache:', e.message);
      setIsOfflineLoaded(true);
      const cached = await getCachedTasks();
      if (cached && cached.length > 0) {
        setReports(cached);
      }
    } finally {
      setRefreshing(false);
    }
  }, [userToken, API_URL]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', fetchReports);
    return unsubscribe;
  }, [navigation, fetchReports]);

  // Real-time task & alert updates directly via Supabase DB WebSocket + notification listener
  useEffect(() => {
    let prevCount = 0;
    const unsubNotif = subscribeAgentNotifications((list) => {
      if (Array.isArray(list)) {
        setNotifications(list);
        if (list.length > prevCount) {
          prevCount = list.length;
          fetchReports();
        }
      }
    });
    const unsubRealtime = subscribeRealtimeSync((evt) => {
      if (!evt?.table || evt.table === 'reports' || evt.table === 'notifications' || evt.table === 'staff' || evt.table === '*') {
        fetchReports();
      }
    });
    return () => {
      unsubNotif();
      unsubRealtime();
    };
  }, [fetchReports]);

  const unreadAlertsCount = notifications.filter((n) => !n.is_read).length;

  const openAlertsModal = () => {
    setAlertsModalVisible(true);
    if (unreadAlertsCount > 0) {
      axios
        .put(`${API_URL}/agent/notifications/read`, {}, { headers: { Authorization: `Bearer ${userToken}` } })
        .catch(() => {});
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    }
  };

  const activeTasks = reports.filter((r) => r.status !== 'Solved' && r.status !== 'Pending Verification' && r.status !== 'Completed');
  const resolvedTasks = reports.filter((r) => r.status === 'Solved' || r.status === 'Pending Verification' || r.status === 'Completed');

  const displayedReports = reports.filter((r) => {
    if (activeFilter === 'Active') {
      return r.status !== 'Solved' && r.status !== 'Pending Verification' && r.status !== 'Completed';
    }
    if (activeFilter === 'Completed') {
      return r.status === 'Solved' || r.status === 'Pending Verification' || r.status === 'Completed';
    }
    return true;
  });

  const getStatusStyle = (status) => {
    if (status === 'Solved' || status === 'Pending Verification' || status === 'Completed') {
      return { accent: '#10B981', bg: '#DCFCE7', text: '#047857' };
    }
    return { accent: '#F59E0B', bg: '#FEF3C7', text: '#B45309' };
  };

  const renderItem = ({ item }) => {
    const isQueued = pendingSyncIds.has(item.id);
    const st = getStatusStyle(item.status);

    return (
      <TouchableOpacity
        style={[styles.card, { borderLeftColor: st.accent }]}
        onPress={() => navigation.navigate('Resolution', { report: item })}
        activeOpacity={0.85}
      >
        <View style={styles.cardTopRow}>
          <View style={styles.ticketTag}>
            <Text style={styles.ticketTagText}>Task #{item.id}</Text>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {isQueued && (
              <View style={styles.queuedPill}>
                <Ionicons name="cloud-upload-outline" size={11} color="#4338CA" />
                <Text style={styles.queuedText}>Syncing</Text>
              </View>
            )}
            <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
              <Text style={[styles.statusText, { color: st.text }]}>● {item.status}</Text>
            </View>
          </View>
        </View>

        <View style={styles.cardBodyRow}>
          {item.image_url ? (
            <Image
              source={{
                uri: item.image_url.startsWith('http') ? item.image_url : `${API_URL}${item.image_url}`,
              }}
              style={styles.thumbImage}
            />
          ) : (
            <View style={styles.thumbPlaceholder}>
              <Ionicons name="camera-outline" size={24} color="#94A3B8" />
            </View>
          )}

          <View style={{ flex: 1 }}>
            <Text style={styles.category}>{item.category}</Text>
            <Text style={styles.desc} numberOfLines={2}>
              {item.description || 'Inspect site and upload resolution proof.'}
            </Text>
          </View>
        </View>

        <View style={styles.addressRow}>
          <Ionicons name="location-sharp" size={14} color="#059669" />
          <Text style={styles.address} numberOfLines={1}>
            {item.district ? `${item.district} • ` : ''}
            {item.address ? item.address.split('\n')[0] : 'GPS Location Tagged'}
          </Text>
        </View>

        <View style={styles.cardFooter}>
          <Text style={styles.geofenceHint}>🛡 10m Geofence Check</Text>
          <View style={styles.inspectBtn}>
            <Text style={styles.inspectBtnText}>Inspect & Resolve</Text>
            <Ionicons name="arrow-forward" size={14} color="#0F172A" />
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Deep Slate Command Header */}
      <ImageBackground
        source={require('../../assets/agent_hero_banner.jpg')}
        style={styles.headerBanner}
        resizeMode="cover"
      >
        <View style={styles.headerOverlay}>
          <View style={styles.topBar}>
            <View style={styles.agentIdentity}>
              <View style={styles.avatarCircle}>
                <Text style={styles.avatarInitial}>
                  {(agent?.name || 'A').charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={{ marginLeft: 12, flex: 1 }}>
                <Text style={styles.agentName} numberOfLines={1}>
                  Agent {agent?.name || 'Officer'}
                </Text>
                <Text style={styles.agentMeta} numberOfLines={1}>
                  {agent?.district ? `📍 ${agent.district}` : 'Municipal Duty'} • {agent?.department || 'Field Ops'}
                </Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TouchableOpacity onPress={openAlertsModal} style={styles.bellBtn} activeOpacity={0.8}>
                <Ionicons name="notifications-outline" size={19} color="#FFFFFF" />
                {unreadAlertsCount > 0 && (
                  <View style={styles.bellBadge}>
                    <Text style={styles.bellBadgeText}>{unreadAlertsCount > 9 ? '9+' : unreadAlertsCount}</Text>
                  </View>
                )}
              </TouchableOpacity>
              <TouchableOpacity onPress={logout} style={styles.logoutBtn} activeOpacity={0.8}>
                <Ionicons name="log-out-outline" size={18} color="#FCA5A5" />
              </TouchableOpacity>
            </View>
          </View>

          {isOfflineLoaded ? (
            <View style={styles.offlineBadge}>
              <Ionicons name="flash" size={12} color="#FCD34D" />
              <Text style={styles.offlineBadgeText}>OFFLINE SQLITE CACHE ACTIVE</Text>
            </View>
          ) : (
            <View style={styles.onlineBadge}>
              <View style={styles.liveDot} />
              <Text style={styles.onlineBadgeText}>LIVE DISPATCH CONNECTED</Text>
            </View>
          )}
        </View>
      </ImageBackground>

      {/* Overlapping Tactical Stats Strip */}
      <View style={styles.statsStrip}>
        <View style={styles.statTile}>
          <Text style={styles.statNumber}>{reports.length}</Text>
          <Text style={styles.statLabel}>Total Tasks</Text>
        </View>
        <View style={[styles.statTile, styles.statBorder]}>
          <Text style={[styles.statNumber, { color: '#D97706' }]}>{activeTasks.length}</Text>
          <Text style={styles.statLabel}>Active</Text>
        </View>
        <View style={styles.statTile}>
          <Text style={[styles.statNumber, { color: '#10B981' }]}>{resolvedTasks.length}</Text>
          <Text style={styles.statLabel}>Verified</Text>
        </View>
      </View>

      {/* Filter Tabs */}
      <View style={styles.filterRow}>
        {['All', 'Active', 'Completed'].map((tab) => {
          const active = activeFilter === tab;
          return (
            <TouchableOpacity
              key={tab}
              style={[styles.filterPill, active && styles.filterPillActive]}
              onPress={() => setActiveFilter(tab)}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>{tab}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <FlatList
        data={displayedReports}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderItem}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 30 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={fetchReports} tintColor="#059669" />}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="checkmark-done-circle-outline" size={48} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No {activeFilter.toLowerCase()} tasks</Text>
            <Text style={styles.emptySub}>Pull down to refresh live dispatches from your district office.</Text>
          </View>
        }
      />

      {/* Agent Real-Time Dispatch Alerts Modal */}
      <Modal
        visible={alertsModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setAlertsModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Live Dispatch Alerts</Text>
              <TouchableOpacity onPress={() => setAlertsModalVisible(false)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={20} color="#0F172A" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
              {notifications.length === 0 ? (
                <View style={{ alignItems: 'center', paddingVertical: 32 }}>
                  <Ionicons name="notifications-off-outline" size={40} color="#94A3B8" />
                  <Text style={{ color: '#64748B', fontWeight: '700', marginTop: 10 }}>No dispatch alerts yet.</Text>
                </View>
              ) : (
                notifications.map((n) => (
                  <TouchableOpacity
                    key={n.id}
                    style={styles.alertRow}
                    onPress={() => {
                      setAlertsModalVisible(false);
                      if (n.report_id) {
                        const match = reports.find((r) => Number(r.id) === Number(n.report_id));
                        if (match) navigation.navigate('Resolution', { report: match });
                      }
                    }}
                    activeOpacity={n.report_id ? 0.75 : 1}
                  >
                    <View style={styles.alertIconWrap}>
                      <Ionicons name="radio" size={18} color="#059669" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.alertTitle}>{n.title}</Text>
                      <Text style={styles.alertMsg}>{n.message}</Text>
                    </View>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  headerBanner: {
    backgroundColor: '#0F172A',
    paddingBottom: 34,
  },
  headerOverlay: {
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 14,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  agentIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  avatarCircle: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: '#10B981',
    borderWidth: 2,
    borderColor: '#6EE7B7',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarInitial: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  agentName: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  agentMeta: {
    fontSize: 12,
    color: '#CBD5E1',
    marginTop: 2,
    fontWeight: '500',
  },
  logoutBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(239, 68, 68, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.35)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  bellBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  bellBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#F59E0B',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#0F172A',
  },
  bellBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 32,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  alertRow: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  alertIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#DCFCE7',
    justifyContent: 'center',
    alignItems: 'center',
  },
  alertTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  alertMsg: {
    fontSize: 12.5,
    color: '#475569',
    marginTop: 2,
    lineHeight: 17,
  },
  onlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.35)',
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#34D399',
    marginRight: 6,
  },
  onlineBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#A7F3D0',
    letterSpacing: 0.6,
  },
  offlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    gap: 5,
  },
  offlineBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FDE68A',
  },

  // Stats Strip
  statsStrip: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: -24,
    marginBottom: 14,
    borderRadius: 18,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 5,
  },
  statTile: {
    flex: 1,
    alignItems: 'center',
  },
  statBorder: {
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#E2E8F0',
  },
  statNumber: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    marginTop: 2,
  },

  // Filter Row
  filterRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    marginBottom: 12,
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterPillActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  filterText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#475569',
  },
  filterTextActive: {
    color: '#FFFFFF',
  },

  // Task Card
  card: {
    backgroundColor: '#FFFFFF',
    padding: 15,
    borderRadius: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderLeftWidth: 5,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  ticketTag: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 8,
  },
  ticketTagText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#475569',
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '800',
  },
  queuedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E0E7FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    gap: 4,
  },
  queuedText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#4338CA',
  },
  cardBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  thumbImage: {
    width: 60,
    height: 60,
    borderRadius: 12,
    marginRight: 12,
    backgroundColor: '#F1F5F9',
  },
  thumbPlaceholder: {
    width: 60,
    height: 60,
    borderRadius: 12,
    marginRight: 12,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  category: {
    fontWeight: '800',
    fontSize: 16,
    color: '#0F172A',
    marginBottom: 3,
  },
  desc: {
    color: '#475569',
    fontSize: 12.5,
    lineHeight: 17,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    gap: 5,
  },
  address: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  geofenceHint: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748B',
  },
  inspectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
    gap: 5,
  },
  inspectBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#065F46',
  },
  emptyBox: {
    marginTop: 40,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 36,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1E293B',
    marginTop: 12,
  },
  emptySub: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
});

export default DashboardScreen;
