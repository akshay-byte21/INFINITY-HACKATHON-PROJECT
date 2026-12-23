import React, { useContext, useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  Platform,
  StatusBar,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import { AuthContext } from '../context/AuthContext';
import { useFocusEffect } from '@react-navigation/native';
import { subscribeRealtimeSync } from '../services/realtimeSync';

const TrackScreen = ({ navigation }) => {
  const { userToken, API_URL } = useContext(AuthContext);
  const [reports, setReports] = useState([]);
  const [activeTab, setActiveTab] = useState('Active');
  const [refreshing, setRefreshing] = useState(false);

  const fetchReports = async () => {
    try {
      const res = await axios.get(`${API_URL}/reports`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      const sorted = (res.data.reports || []).sort(
        (a, b) => new Date(b.created_at) - new Date(a.created_at)
      );
      setReports(sorted);
    } catch (e) {
      console.error(e);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchReports();
    }, [userToken])
  );

  useEffect(() => {
    if (!userToken) return;
    const unsub = subscribeRealtimeSync((evt) => {
      if (!evt?.table || evt.table === 'reports' || evt.table === '*') {
        fetchReports();
      }
    });
    return unsub;
  }, [userToken, API_URL]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchReports();
    setRefreshing(false);
  };

  const activeList = reports.filter((r) => r.status !== 'Completed' && r.status !== 'Solved');
  const solvedList = reports.filter((r) => r.status === 'Completed' || r.status === 'Solved');
  const filteredReports = activeTab === 'Active' ? activeList : solvedList;

  const getAccent = (status) => {
    if (status === 'Solved' || status === 'Completed') return '#16A34A';
    if (status === 'In Progress') return '#EA580C';
    return '#D97706';
  };

  const getBadgeStyle = (status) => {
    if (status === 'Solved' || status === 'Completed') {
      return { bg: '#DCFCE7', text: '#15803D' };
    }
    if (status === 'In Progress') {
      return { bg: '#FFEDD5', text: '#C2410C' };
    }
    return { bg: '#FEF3C7', text: '#B45309' };
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Live Complaint Tracker</Text>
        <View style={styles.liveSubRow}>
          <View style={styles.liveDot} />
          <Text style={styles.liveSubText}>Real-time municipal status</Text>
        </View>
      </View>

      {/* Segmented Pill Toggle */}
      <View style={styles.segmentedWrapper}>
        <View style={styles.segmentedTrack}>
          <TouchableOpacity
            style={[styles.segmentBtn, activeTab === 'Active' && styles.segmentBtnActive]}
            onPress={() => setActiveTab('Active')}
            activeOpacity={0.8}
          >
            <Text style={[styles.segmentText, activeTab === 'Active' && styles.segmentTextActive]}>
              Active ({activeList.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.segmentBtn, activeTab === 'Solved' && styles.segmentBtnActive]}
            onPress={() => setActiveTab('Solved')}
            activeOpacity={0.8}
          >
            <Text style={[styles.segmentText, activeTab === 'Solved' && styles.segmentTextActive]}>
              Resolved ({solvedList.length})
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#059669" />}
      >
        {filteredReports.map((report, idx) => {
          const accent = getAccent(report.status);
          const badge = getBadgeStyle(report.status);
          const dateObj = new Date(report.created_at);
          const dateStr = dateObj.toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          });

          return (
            <TouchableOpacity
              key={report.id || idx}
              style={[styles.card, { borderLeftColor: accent }]}
              onPress={() => navigation.navigate('StatusDetails', { report })}
              activeOpacity={0.85}
            >
              <View style={styles.cardTop}>
                <View style={styles.ticketBadge}>
                  <Text style={styles.ticketBadgeText}>Ticket #{report.id}</Text>
                </View>
                <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
                  <Text style={[styles.statusText, { color: badge.text }]}>● {report.status}</Text>
                </View>
              </View>

              <Text style={styles.categoryTitle}>{report.category || 'Civic Problem'}</Text>

              <View style={styles.metaRow}>
                <Ionicons name="location-sharp" size={14} color="#64748B" />
                <Text style={styles.metaText} numberOfLines={1}>
                  {report.district ? `${report.district} • ` : ''}
                  {report.address ? report.address.split('\n')[0] : 'GPS Location'}
                </Text>
              </View>

              <View style={styles.cardDivider} />

              <View style={styles.cardFooter}>
                <Text style={styles.dateText}>Filed {dateStr}</Text>
                <View style={styles.trackCta}>
                  <Text style={styles.trackCtaText}>
                    {report.assigned_staff_id ? 'Agent Dispatched • View Live' : 'Track Status'}
                  </Text>
                  <Ionicons name="arrow-forward-circle" size={18} color="#059669" />
                </View>
              </View>
            </TouchableOpacity>
          );
        })}

        {filteredReports.length === 0 && (
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIconWrap}>
              <Ionicons name="compass-outline" size={44} color="#94A3B8" />
            </View>
            <Text style={styles.emptyTitle}>No {activeTab.toLowerCase()} complaints</Text>
            <Text style={styles.emptyText}>
              {activeTab === 'Active'
                ? 'All your reported issues have been resolved!'
                : 'Completed tickets will appear here once resolved.'}
            </Text>
          </View>
        )}

        <View style={{ height: 110 }} />
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    paddingTop: 16,
    paddingBottom: 14,
    paddingHorizontal: 20,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
  },
  liveSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#10B981',
    marginRight: 6,
  },
  liveSubText: {
    fontSize: 12,
    color: '#059669',
    fontWeight: '700',
  },
  segmentedWrapper: {
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  segmentedTrack: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 16,
    padding: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  segmentText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#64748B',
  },
  segmentTextActive: {
    color: '#059669',
  },
  content: {
    paddingHorizontal: 18,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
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
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  ticketBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 8,
  },
  ticketBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#475569',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  categoryTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 6,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  metaText: {
    fontSize: 12.5,
    color: '#64748B',
    fontWeight: '500',
    flex: 1,
  },
  cardDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 12,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dateText: {
    fontSize: 12,
    color: '#94A3B8',
    fontWeight: '600',
  },
  trackCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  trackCtaText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#059669',
  },
  emptyContainer: {
    marginTop: 40,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 32,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1E293B',
  },
  emptyText: {
    marginTop: 6,
    color: '#64748B',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
});

export default TrackScreen;
