import React, { useState, useContext, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  SafeAreaView,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AuthContext } from '../context/AuthContext';
import axios from 'axios';
import { useFocusEffect } from '@react-navigation/native';
import * as Animatable from 'react-native-animatable';
import { subscribeCitizenNotifications } from '../services/notificationService';

const NotificationsScreen = ({ navigation }) => {
  const { userToken, API_URL } = useContext(AuthContext);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchNotifications = async (markRead = true) => {
    try {
      const res = await axios.get(`${API_URL}/notifications`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      setNotifications(res.data.notifications || []);
      if (markRead) {
        axios
          .put(`${API_URL}/notifications/read`, {}, { headers: { Authorization: `Bearer ${userToken}` } })
          .catch(() => {});
      }
    } catch (e) {
      console.log('Failed to fetch notifications', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchNotifications(true);
    }, [])
  );

  // Live updates when new real-time push notifications arrive
  useEffect(() => {
    const unsub = subscribeCitizenNotifications((list) => {
      if (Array.isArray(list)) setNotifications(list);
    });
    return unsub;
  }, []);

  const handleOpenNotification = async (item) => {
    if (!item.report_id) return;
    try {
      const res = await axios.get(`${API_URL}/reports/${item.report_id}`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      if (res.data?.report) {
        navigation.navigate('StatusDetails', { report: res.data.report });
      }
    } catch (e) {}
  };

  const formatDateTime = (dateStr) => {
    if (!dateStr) return '';
    const reportDate = new Date(dateStr);
    return reportDate.toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  };

  const getIconConfig = (item) => {
    const t = (item.title || '').toLowerCase();
    if (t.includes('dispatched') || t.includes('assigned')) {
      return { name: 'person-circle', color: '#2563EB', bg: '#EFF6FF' };
    }
    if (t.includes('repaired')) {
      return { name: 'hammer', color: '#EA580C', bg: '#FFEDD5' };
    }
    if (t.includes('solved')) {
      return { name: 'checkmark-circle', color: '#16A34A', bg: '#DCFCE7' };
    }
    if (t.includes('reported')) {
      return { name: 'document-text', color: '#059669', bg: '#ECFDF5' };
    }
    return { name: 'notifications', color: '#059669', bg: '#ECFDF5' };
  };

  const renderItem = ({ item, index }) => {
    const icon = getIconConfig(item);
    return (
      <Animatable.View animation="fadeInUp" delay={Math.min(index * 60, 300)}>
        <TouchableOpacity
          style={[styles.notificationCard, !item.is_read && styles.unreadCard]}
          onPress={() => handleOpenNotification(item)}
          activeOpacity={item.report_id ? 0.8 : 1}
        >
          <View style={[styles.iconContainer, { backgroundColor: icon.bg }]}>
            <Ionicons name={icon.name} size={26} color={icon.color} />
          </View>
          <View style={styles.contentContainer}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
              {!item.is_read && <View style={styles.unreadDot} />}
            </View>
            <Text style={styles.message}>{item.message}</Text>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={styles.time}>{formatDateTime(item.created_at)}</Text>
              {item.report_id ? (
                <Text style={styles.tapLink}>View Live Tracker →</Text>
              ) : null}
            </View>
          </View>
        </TouchableOpacity>
      </Animatable.View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <View style={{ alignItems: 'center' }}>
          <Text style={styles.headerTitle}>Live Notifications</Text>
          <View style={styles.liveSub}>
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>Real-time updates active</Text>
          </View>
        </View>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#059669" />
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderItem}
          contentContainerStyle={styles.listContainer}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                fetchNotifications(true);
              }}
              tintColor="#059669"
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="notifications-off-outline" size={56} color="#94A3B8" />
              <Text style={styles.emptyText}>No notifications yet.</Text>
              <Text style={styles.emptySub}>You'll receive instant alerts as soon as your complaints progress.</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backButton: {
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
  liveSub: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
    marginRight: 5,
  },
  liveText: {
    fontSize: 11,
    color: '#059669',
    fontWeight: '700',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContainer: {
    padding: 16,
    paddingBottom: 40,
  },
  notificationCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 15,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  unreadCard: {
    borderColor: '#A7F3D0',
    backgroundColor: '#F0FDF4',
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  contentContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 4,
    flex: 1,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#059669',
    marginLeft: 6,
  },
  message: {
    fontSize: 13,
    color: '#475569',
    marginBottom: 8,
    lineHeight: 19,
  },
  time: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '600',
  },
  tapLink: {
    fontSize: 11.5,
    color: '#059669',
    fontWeight: '800',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 90,
    paddingHorizontal: 30,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#334155',
    marginTop: 14,
  },
  emptySub: {
    fontSize: 13,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
});

export default NotificationsScreen;
