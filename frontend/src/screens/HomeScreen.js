import React, { useContext, useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  ScrollView,
  Image,
  ImageBackground,
  Modal,
  Animated,
  Dimensions,
  Platform,
  StatusBar,
  Alert,
} from 'react-native';
import { AuthContext } from '../context/AuthContext';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import axios from 'axios';
import { subscribeCitizenNotifications } from '../services/notificationService';
import { subscribeRealtimeSync } from '../services/realtimeSync';

const HomeScreen = ({ navigation }) => {
  const { userToken, API_URL, logout } = useContext(AuthContext);
  const [reports, setReports] = useState([]);
  const [allReports, setAllReports] = useState([]);
  const [userName, setUserName] = useState('Citizen');
  const [unreadCount, setUnreadCount] = useState(0);

  // Sidebar Menu State
  const [menuVisible, setMenuVisible] = useState(false);
  const [slideAnim] = useState(new Animated.Value(-Dimensions.get('window').width));

  const toggleMenu = () => {
    if (menuVisible) {
      Animated.timing(slideAnim, {
        toValue: -Dimensions.get('window').width,
        duration: 280,
        useNativeDriver: true,
      }).start(() => setMenuVisible(false));
    } else {
      setMenuVisible(true);
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 280,
        useNativeDriver: true,
      }).start();
    }
  };

  useEffect(() => {
    fetchUser();
    fetchReports();
    const unsubNotif = subscribeCitizenNotifications((list) => {
      if (Array.isArray(list)) {
        setUnreadCount(list.filter((n) => !n.is_read).length);
        fetchReports();
      }
    });
    const unsubRealtime = subscribeRealtimeSync((evt) => {
      if (!evt?.table || evt.table === 'reports' || evt.table === 'users' || evt.table === 'notifications' || evt.table === '*') {
        fetchUser();
        fetchReports();
      }
    });
    return () => {
      unsubNotif();
      unsubRealtime();
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchUser();
      fetchReports();
    }, [userToken])
  );

  const fetchUser = async () => {
    try {
      const res = await axios.get(`${API_URL}/user`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      if (res.data.name) {
        if (res.data.name === 'User' || res.data.name.trim() === '') {
          navigation.replace('NameSetup');
        } else {
          setUserName(res.data.name);
        }
      } else {
        navigation.replace('NameSetup');
      }
    } catch (e) {
      const status = e.response?.status;
      if (status === 401 || status === 403 || status === 404) {
        console.log('Citizen account invalid or deleted, signing out cleanly');
        logout();
        return;
      }
      console.log('Failed to fetch user', e);
    }
  };

  const fetchReports = async () => {
    try {
      const res = await axios.get(`${API_URL}/reports`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      const list = res.data.reports || [];
      setAllReports(list);
      setReports(list.slice(0, 4));
    } catch (e) {
      console.error(e);
    }
  };

  const getCategoryCount = (catName) => {
    if (catName === 'Others') {
      return allReports.filter((r) => !['Road', 'Garbage', 'Water', 'Street Light'].includes(r.category)).length;
    }
    return allReports.filter((r) => r.category === catName).length;
  };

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

  const activeCount = allReports.filter((r) => r.status !== 'Solved' && r.status !== 'Completed').length;
  const solvedCount = allReports.filter((r) => r.status === 'Solved' || r.status === 'Completed').length;

  const categories = [
    { name: 'Road', icon: 'car-sport', bgColor: '#EFF6FF', iconColor: '#2563EB', border: '#BFDBFE' },
    { name: 'Garbage', icon: 'trash', bgColor: '#FEF2F2', iconColor: '#DC2626', border: '#FECACA' },
    { name: 'Water', icon: 'water', bgColor: '#ECFEFF', iconColor: '#0891B2', border: '#A5F3FC' },
    { name: 'Street Light', icon: 'bulb', bgColor: '#FFFBEB', iconColor: '#D97706', border: '#FDE68A' },
    { name: 'Others', icon: 'apps', bgColor: '#F1F5F9', iconColor: '#475569', border: '#CBD5E1' },
  ];

  const getStatusTheme = (status) => {
    if (status === 'Solved' || status === 'Completed') {
      return { bg: '#DCFCE7', dot: '#16A34A', text: '#15803D' };
    }
    if (status === 'In Progress') {
      return { bg: '#FFEDD5', dot: '#EA580C', text: '#C2410C' };
    }
    return { bg: '#FEF3C7', dot: '#D97706', text: '#B45309' };
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Modern Top App Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={toggleMenu} style={styles.headerIconBtn} activeOpacity={0.7}>
            <Ionicons name="menu" size={24} color="#0F172A" />
          </TouchableOpacity>

          <View style={styles.headerTitleContainer}>
            <Text style={styles.greeting}>Hello, {userName}</Text>
            <View style={styles.subGreetingRow}>
              <View style={styles.onlineDot} />
              <Text style={styles.subGreeting}>Smart Civic Portal • AP</Text>
            </View>
          </View>

          <TouchableOpacity
            onPress={() => navigation.navigate('Notifications')}
            style={styles.headerIconBtn}
            activeOpacity={0.7}
          >
            <Ionicons name="notifications-outline" size={23} color="#0F172A" />
            {(unreadCount > 0 || activeCount > 0) && (
              <View style={unreadCount > 0 ? styles.unreadBadge : styles.notifDot}>
                {unreadCount > 0 ? (
                  <Text style={styles.unreadBadgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
                ) : null}
              </View>
            )}
          </TouchableOpacity>
        </View>

        {/* Hero AI Scanner Banner with Custom Smart City Artwork */}
        <TouchableOpacity
          activeOpacity={0.92}
          onPress={() => navigation.navigate('Camera')}
          style={styles.heroCardShadow}
        >
          <ImageBackground
            source={require('../../assets/civic_hero_banner.jpg')}
            style={styles.heroBanner}
            imageStyle={{ borderRadius: 22 }}
            resizeMode="cover"
          >
            <View style={styles.heroOverlay}>
              <View style={styles.heroAiBadge}>
                <Ionicons name="sparkles" size={12} color="#34D399" />
                <Text style={styles.heroAiBadgeText}>AI SMART DETECTION</Text>
              </View>

              <Text style={styles.heroTitle}>Report a Civic Issue</Text>
              <Text style={styles.heroSubtitle}>
                Snap a photo & let AI auto-tag GPS and route it to your district office.
              </Text>

              <View style={styles.heroCtaPill}>
                <Ionicons name="camera" size={16} color="#064E3B" />
                <Text style={styles.heroCtaText}>Scan & Report</Text>
                <Ionicons name="arrow-forward" size={15} color="#064E3B" />
              </View>
            </View>
          </ImageBackground>
        </TouchableOpacity>

        {/* Impact Summary Strip */}
        <View style={styles.statsStrip}>
          <View style={styles.statTile}>
            <Text style={styles.statValue}>{allReports.length}</Text>
            <Text style={styles.statLabel}>Total Filed</Text>
          </View>
          <View style={[styles.statTile, styles.statTileMid]}>
            <Text style={[styles.statValue, { color: '#EA580C' }]}>{activeCount}</Text>
            <Text style={styles.statLabel}>Active</Text>
          </View>
          <View style={styles.statTile}>
            <Text style={[styles.statValue, { color: '#16A34A' }]}>{solvedCount}</Text>
            <Text style={styles.statLabel}>Resolved</Text>
          </View>
        </View>

        {/* Categories Section */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Quick Categories</Text>
          <TouchableOpacity onPress={() => navigation.navigate('Reports')}>
            <Text style={styles.viewAllText}>Explore All →</Text>
          </TouchableOpacity>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoriesContainer}>
          {categories.map((cat, index) => {
            const count = getCategoryCount(cat.name);
            return (
              <TouchableOpacity
                key={index}
                style={styles.categoryCard}
                onPress={() => navigation.navigate('Reports', { filter: cat.name })}
                activeOpacity={0.8}
              >
                <View style={[styles.categoryIconBg, { backgroundColor: cat.bgColor, borderColor: cat.border }]}>
                  <Ionicons name={cat.icon} size={24} color={cat.iconColor} />
                  {count > 0 && (
                    <View style={styles.categoryBadge}>
                      <Text style={styles.categoryBadgeText}>{count}</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.categoryName} numberOfLines={1}>{cat.name}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Recent Reports Section */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent Activity</Text>
          <TouchableOpacity onPress={() => navigation.navigate('Track')}>
            <Text style={styles.viewAllText}>Live Tracker →</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.reportsContainer}>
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
                        {report.category || 'Civic Issue'}
                      </Text>
                      <Text style={styles.timeText}>{formatDateTime(report.created_at)}</Text>
                    </View>

                    <View style={styles.locationRow}>
                      <Ionicons name="location-sharp" size={13} color="#64748B" />
                      <Text style={styles.reportLocation} numberOfLines={1}>
                        {report.district ? `${report.district} • ` : ''}
                        {report.address ? report.address.split('\n')[0] : 'GPS Tagged'}
                      </Text>
                    </View>

                    <View style={styles.reportFooterRow}>
                      <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                        <View style={[styles.statusDot, { backgroundColor: st.dot }]} />
                        <Text style={[styles.statusText, { color: st.text }]}>
                          {report.status || 'Pending'}
                        </Text>
                      </View>
                      <View style={styles.trackMiniRow}>
                        <Text style={styles.trackMiniText}>Track</Text>
                        <Ionicons name="chevron-forward" size={14} color="#059669" />
                      </View>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })
          ) : (
            <View style={styles.emptyCard}>
              <Ionicons name="leaf-outline" size={40} color="#94A3B8" />
              <Text style={styles.noReportsText}>No civic issues reported yet</Text>
              <Text style={styles.noReportsSub}>Tap the green camera button below to report your first issue.</Text>
            </View>
          )}
        </View>

        {/* Bottom spacer for floating tab bar */}
        <View style={{ height: 110 }} />
      </ScrollView>

      {/* Modern Slide-out Drawer */}
      <Modal visible={menuVisible} transparent={true} animationType="none" onRequestClose={toggleMenu}>
        <View style={styles.modalOverlay}>
          <TouchableOpacity style={styles.modalCloseArea} onPress={toggleMenu} activeOpacity={1} />
          <Animated.View style={[styles.drawerMenu, { transform: [{ translateX: slideAnim }] }]}>
            <View style={styles.drawerHeader}>
              <View style={styles.drawerAvatar}>
                <Text style={styles.drawerAvatarText}>
                  {(userName || 'C').charAt(0).toUpperCase()}
                </Text>
              </View>
              <Text style={styles.drawerTitle}>{userName}</Text>
              <Text style={styles.drawerSubtitle}>Verified Citizen • AP Civic Grid</Text>
            </View>

            <TouchableOpacity style={styles.drawerItem} onPress={() => { toggleMenu(); navigation.navigate('Profile'); }}>
              <View style={styles.drawerIconWrap}>
                <Ionicons name="person-outline" size={20} color="#059669" />
              </View>
              <Text style={styles.drawerItemText}>Profile & Rewards</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.drawerItem} onPress={() => { toggleMenu(); navigation.navigate('Reports'); }}>
              <View style={styles.drawerIconWrap}>
                <Ionicons name="document-text-outline" size={20} color="#059669" />
              </View>
              <Text style={styles.drawerItemText}>My Reports</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.drawerItem} onPress={() => { toggleMenu(); navigation.navigate('Track'); }}>
              <View style={styles.drawerIconWrap}>
                <Ionicons name="compass-outline" size={20} color="#059669" />
              </View>
              <Text style={styles.drawerItemText}>Live Tracker</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.drawerItem} onPress={() => { toggleMenu(); navigation.navigate('ChangePassword'); }}>
              <View style={styles.drawerIconWrap}>
                <Ionicons name="lock-closed-outline" size={20} color="#059669" />
              </View>
              <Text style={styles.drawerItemText}>Change Password</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.drawerItem}
              onPress={() => {
                toggleMenu();
                Alert.alert('Civic Support', '24/7 AP Municipal Helpline integrated with District Dashboards.');
              }}
            >
              <View style={styles.drawerIconWrap}>
                <Ionicons name="help-circle-outline" size={20} color="#059669" />
              </View>
              <Text style={styles.drawerItemText}>Help & Support</Text>
            </TouchableOpacity>

            <View style={{ flex: 1 }} />

            <TouchableOpacity
              style={[styles.drawerItem, styles.drawerLogoutBtn]}
              onPress={() => {
                toggleMenu();
                logout && logout();
              }}
            >
              <Ionicons name="log-out-outline" size={22} color="#DC2626" />
              <Text style={[styles.drawerItemText, { color: '#DC2626', fontWeight: '700' }]}>Log Out</Text>
            </TouchableOpacity>
          </Animated.View>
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
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  headerIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  notifDot: {
    position: 'absolute',
    top: 10,
    right: 11,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10B981',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  unreadBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#EF4444',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  unreadBadgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
  },
  headerTitleContainer: {
    flex: 1,
    alignItems: 'center',
  },
  greeting: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  subGreetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  onlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
    marginRight: 5,
  },
  subGreeting: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },

  // Hero Card
  heroCardShadow: {
    borderRadius: 22,
    shadowColor: '#064E3B',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.28,
    shadowRadius: 18,
    elevation: 8,
    marginBottom: 16,
  },
  heroBanner: {
    width: '100%',
    minHeight: 168,
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: '#064E3B',
  },
  heroOverlay: {
    flex: 1,
    padding: 20,
    backgroundColor: 'rgba(6, 78, 59, 0.35)',
    justifyContent: 'space-between',
  },
  heroAiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    gap: 5,
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.4)',
  },
  heroAiBadgeText: {
    color: '#ECFDF5',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    marginTop: 10,
    letterSpacing: -0.3,
  },
  heroSubtitle: {
    color: '#D1FAE5',
    fontSize: 12.5,
    lineHeight: 18,
    maxWidth: '72%',
    marginTop: 4,
    marginBottom: 14,
  },
  heroCtaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 24,
    gap: 6,
  },
  heroCtaText: {
    color: '#064E3B',
    fontSize: 13,
    fontWeight: '800',
  },

  // Stats Strip
  statsStrip: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingVertical: 14,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  statTile: {
    flex: 1,
    alignItems: 'center',
  },
  statTileMid: {
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#E2E8F0',
  },
  statValue: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 2,
  },

  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  viewAllText: {
    color: '#059669',
    fontSize: 13,
    fontWeight: '700',
  },

  // Categories
  categoriesContainer: {
    paddingBottom: 6,
    marginBottom: 22,
  },
  categoryCard: {
    alignItems: 'center',
    marginRight: 16,
    width: 72,
  },
  categoryIconBg: {
    width: 62,
    height: 62,
    borderRadius: 20,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 7,
  },
  categoryName: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    textAlign: 'center',
  },
  categoryBadge: {
    position: 'absolute',
    top: -5,
    right: -5,
    backgroundColor: '#EF4444',
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  categoryBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },

  // Report Cards
  reportsContainer: {
    marginBottom: 10,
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
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    alignItems: 'center',
  },
  reportImageContainer: {
    width: 74,
    height: 74,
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
    resizeMode: 'cover',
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
    fontSize: 15.5,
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
  trackMiniRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  trackMiniText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#059669',
    marginRight: 2,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  noReportsText: {
    color: '#334155',
    fontSize: 15,
    fontWeight: '700',
    marginTop: 10,
  },
  noReportsSub: {
    color: '#94A3B8',
    fontSize: 12.5,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },

  // Drawer
  modalOverlay: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
  },
  modalCloseArea: {
    flex: 1,
  },
  drawerMenu: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: Dimensions.get('window').width * 0.78,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 4, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 14,
    elevation: 14,
    paddingBottom: 30,
  },
  drawerHeader: {
    backgroundColor: '#064E3B',
    paddingTop: 58,
    paddingBottom: 24,
    paddingHorizontal: 22,
    marginBottom: 14,
  },
  drawerAvatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#10B981',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#A7F3D0',
    marginBottom: 12,
  },
  drawerAvatarText: {
    fontSize: 24,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  drawerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  drawerSubtitle: {
    fontSize: 12.5,
    color: '#A7F3D0',
    marginTop: 3,
    fontWeight: '600',
  },
  drawerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 20,
  },
  drawerIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#ECFDF5',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  drawerItemText: {
    fontSize: 15,
    color: '#1E293B',
    fontWeight: '600',
  },
  drawerLogoutBtn: {
    marginHorizontal: 20,
    backgroundColor: '#FEF2F2',
    borderRadius: 14,
    paddingVertical: 14,
    gap: 10,
  },
});

export default HomeScreen;
