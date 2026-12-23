import React, { useContext, useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  ScrollView,
  Image,
  ActivityIndicator,
  Platform,
  StatusBar,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { AuthContext } from '../context/AuthContext';
import axios from 'axios';
import { initDatabase, cacheReports, getCachedReports, getPendingReports } from '../services/sqliteService';
import { initSyncManager, syncPendingReports, addSyncListener } from '../services/syncManager';
import { subscribeRealtimeSync } from '../services/realtimeSync';

const FILTER_OPTIONS = ['All', 'Road', 'Garbage', 'Water', 'Street Light', 'Others'];

const ReportsScreen = ({ navigation, route }) => {
  const { userToken, API_URL } = useContext(AuthContext);
  const [allReports, setAllReports] = useState([]);
  const [pendingReports, setPendingReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isOfflineMode, setIsOfflineMode] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState(route.params?.filter || 'All');

  useEffect(() => {
    if (route.params?.filter) {
      setSelectedFilter(route.params.filter);
    }
  }, [route.params?.filter]);

  useEffect(() => {
    initDatabase();
    if (userToken && API_URL) {
      const unsub = initSyncManager(userToken, API_URL);
      syncPendingReports(userToken, API_URL);
      return unsub;
    }
  }, [userToken, API_URL]);

  useEffect(() => {
    const unsub = addSyncListener(async () => {
      const pending = await getPendingReports();
      setPendingReports(pending);
      const cached = await getCachedReports();
      if (cached && cached.length > 0) {
        setAllReports(cached);
      }
    });
    return unsub;
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchReports();
    }, [])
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

  const fetchReports = async () => {
    try {
      const cached = await getCachedReports();
      if (cached && cached.length > 0) {
        setAllReports(cached);
        setLoading(false);
      }

      const pending = await getPendingReports();
      setPendingReports(pending);

      const res = await axios.get(`${API_URL}/reports`, {
        headers: { Authorization: `Bearer ${userToken}` },
        timeout: 8000,
      });
      const fetchedReports = res.data.reports || [];
      setIsOfflineMode(false);
      await cacheReports(fetchedReports);
      setAllReports(fetchedReports);
    } catch (e) {
      console.warn('Network error, serving from SQLite cache:', e.message);
      setIsOfflineMode(true);
      const cached = await getCachedReports();
      if (cached && cached.length > 0) {
        setAllReports(cached);
      }
    } finally {
      setLoading(false);
    }
  };

  const reports = allReports.filter((r) => {
    if (!selectedFilter || selectedFilter === 'All') return true;
    if (selectedFilter === 'Others') {
      return !['Road', 'Garbage', 'Water', 'Street Light'].includes(r.category);
    }
    return r.category === selectedFilter;
  });

  const formatDateTime = (dateStr) => {
    if (!dateStr) return '';
    const reportDate = new Date(dateStr);
    return reportDate.toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  };

  const getStatusTheme = (status) => {
    if (status === 'Completed' || status === 'Solved') {
      return { bg: '#DCFCE7', dot: '#16A34A', text: '#15803D' };
    }
    if (status === 'In Progress') {
      return { bg: '#FFEDD5', dot: '#EA580C', text: '#C2410C' };
    }
    return { bg: '#FEF3C7', dot: '#D97706', text: '#B45309' };
  };

  if (loading && allReports.length === 0 && pendingReports.length === 0) {
    return (
      <View style={styles.loaderContainer}>
        <ActivityIndicator size="large" color="#059669" />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconButton}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <View style={{ alignItems: 'center' }}>
          <Text style={styles.headerTitle}>All Reports ({reports.length})</Text>
          {isOfflineMode && <Text style={styles.offlineSubtitle}>⚡ Offline SQLite Mode</Text>}
        </View>
        <View style={{ width: 40 }} />
      </View>

      {/* Filter Pills */}
      <View style={styles.filterBarWrapper}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterBar}>
          {FILTER_OPTIONS.map((cat) => {
            const active = selectedFilter === cat;
            return (
              <TouchableOpacity
                key={cat}
                style={[styles.filterPill, active && styles.filterPillActive]}
                onPress={() => setSelectedFilter(cat)}
                activeOpacity={0.8}
              >
                <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>{cat}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Pending Offline Reports */}
        {pendingReports.length > 0 && selectedFilter === 'All' && (
          <View style={styles.pendingSection}>
            <Text style={styles.sectionTitle}>Queued for Auto-Sync ({pendingReports.length})</Text>
            {pendingReports.map((item, idx) => (
              <View key={`pending-${idx}`} style={[styles.reportCard, styles.pendingCard]}>
                <View style={styles.reportImageContainer}>
                  {item.image_uri ? (
                    <Image source={{ uri: item.image_uri }} style={styles.reportImage} />
                  ) : (
                    <Ionicons name="image-outline" size={28} color="#94A3B8" />
                  )}
                </View>
                <View style={styles.reportDetails}>
                  <Text style={styles.reportTitle}>{item.category || 'Civic Issue'}</Text>
                  <View style={styles.locationRow}>
                    <Ionicons name="location-sharp" size={13} color="#64748B" />
                    <Text style={styles.reportLocation} numberOfLines={1}>{item.address || 'GPS Tagged'}</Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: '#FEF3C7' }]}>
                    <Ionicons name="cloud-upload-outline" size={12} color="#D97706" style={{ marginRight: 4 }} />
                    <Text style={[styles.statusText, { color: '#B45309' }]}>Saved Offline (Syncing)</Text>
                  </View>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Reports List */}
        {reports.length > 0 ? (
          reports.map((report, idx) => {
            const st = getStatusTheme(report.status);
            return (
              <TouchableOpacity
                key={report.id || idx}
                style={styles.reportCard}
                onPress={() => navigation.navigate('StatusDetails', { report })}
                activeOpacity={0.85}
              >
                <View style={styles.reportImageContainer}>
                  {report.image_url ? (
                    <Image
                      source={{
                        uri: report.image_url.startsWith('http')
                          ? report.image_url
                          : `${API_URL}${report.image_url}`,
                      }}
                      style={styles.reportImage}
                    />
                  ) : (
                    <Ionicons name="image-outline" size={28} color="#94A3B8" />
                  )}
                </View>

                <View style={styles.reportDetails}>
                  <View style={styles.reportTopRow}>
                    <Text style={styles.reportTitle} numberOfLines={1}>
                      #{report.id} • {report.category || 'Civic Issue'}
                    </Text>
                    <Text style={styles.timeText}>{formatDateTime(report.created_at)}</Text>
                  </View>

                  <View style={styles.locationRow}>
                    <Ionicons name="location-sharp" size={13} color="#64748B" />
                    <Text style={styles.reportLocation} numberOfLines={1}>
                      {report.district ? `${report.district} • ` : ''}
                      {report.address ? report.address.split('\n')[0] : 'Location Recorded'}
                    </Text>
                  </View>

                  <View style={styles.reportFooterRow}>
                    <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                      <View style={[styles.statusDot, { backgroundColor: st.dot }]} />
                      <Text style={[styles.statusText, { color: st.text }]}>{report.status || 'Pending'}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
                  </View>
                </View>
              </TouchableOpacity>
            );
          })
        ) : (
          pendingReports.length === 0 && (
            <View style={styles.emptyBox}>
              <Ionicons name="folder-open-outline" size={44} color="#94A3B8" />
              <Text style={styles.noReportsText}>No reports in "{selectedFilter}"</Text>
            </View>
          )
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
  loaderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  offlineSubtitle: {
    fontSize: 10.5,
    color: '#D97706',
    fontWeight: '700',
    marginTop: 2,
  },
  filterBarWrapper: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  filterBar: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterPillActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  filterPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  filterPillTextActive: {
    color: '#FFFFFF',
  },
  content: {
    padding: 16,
  },
  pendingSection: {
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#64748B',
    marginBottom: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  pendingCard: {
    borderLeftWidth: 4,
    borderLeftColor: '#F59E0B',
    backgroundColor: '#FFFDF5',
  },
  reportCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    alignItems: 'center',
  },
  reportImageContainer: {
    width: 72,
    height: 72,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
    overflow: 'hidden',
  },
  reportImage: {
    width: '100%',
    height: '100%',
  },
  reportDetails: {
    flex: 1,
  },
  reportTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  reportTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    flex: 1,
    marginRight: 6,
  },
  timeText: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '600',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  reportLocation: {
    fontSize: 12,
    color: '#64748B',
    marginLeft: 4,
    flex: 1,
    fontWeight: '500',
  },
  reportFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  emptyBox: {
    marginTop: 40,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 36,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  noReportsText: {
    marginTop: 12,
    color: '#475569',
    fontSize: 15,
    fontWeight: '700',
  },
});

export default ReportsScreen;
