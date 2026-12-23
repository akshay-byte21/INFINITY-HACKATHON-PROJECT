import React, { useContext, useState, useEffect, useCallback } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  SafeAreaView, 
  TouchableOpacity, 
  ScrollView, 
  Image, 
  Alert, 
  Platform,
  StatusBar,
  Modal,
  RefreshControl,
  Linking
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AuthContext } from '../context/AuthContext';
import axios from 'axios';
import * as Animatable from 'react-native-animatable';
import { subscribeRealtimeSync } from '../services/realtimeSync';

const StatusDetailsScreen = ({ navigation, route }) => {
  const initialReport = route.params.report;
  const { API_URL, userToken } = useContext(AuthContext);

  const [report, setReport] = useState(initialReport);
  const [currentStatus, setCurrentStatus] = useState(initialReport.status || 'Pending');
  const [isUpdating, setIsUpdating] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedImage, setSelectedImage] = useState(null);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [lastPollTime, setLastPollTime] = useState(new Date());

  // Format date and time helpers
  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const formatTime = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
  };

  const formatDateTime = (dateStr) => {
    if (!dateStr) return '';
    return `${formatDate(dateStr)}, ${formatTime(dateStr)}`;
  };

  // Live polling: Fetch fresh report state from backend every 5 seconds (just like Amazon / Swiggy delivery tracker)
  const fetchLiveStatus = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    try {
      const res = await axios.get(`${API_URL}/reports/${initialReport.id}`, {
        headers: { Authorization: `Bearer ${userToken}` },
        timeout: 6000
      });
      if (res.data && res.data.report) {
        setReport(res.data.report);
        setCurrentStatus(res.data.report.status || 'Pending');
        setLastPollTime(new Date());
      }
    } catch (err) {
      // Silently ignore transient network drops during background polling
    } finally {
      if (isManualRefresh) setRefreshing(false);
    }
  }, [API_URL, initialReport.id, userToken]);

  // Live real-time DB sync via Supabase WebSocket + 15s safety fallback poll
  useEffect(() => {
    fetchLiveStatus(); // Immediate initial fetch
    const unsubRealtime = subscribeRealtimeSync((evt) => {
      const matchesReport =
        !evt?.table ||
        evt.table === '*' ||
        (evt.table === 'reports' && (!evt.record_id || Number(evt.record_id) === Number(initialReport.id)));
      if (matchesReport) {
        fetchLiveStatus(false);
      }
    });
    const pollInterval = setInterval(() => {
      fetchLiveStatus(false);
    }, 15000);

    return () => {
      unsubRealtime();
      clearInterval(pollInterval);
    };
  }, [fetchLiveStatus, initialReport.id]);

  // Determine which step is active / completed / pending
  const isObserved = !!(report.reviewed_at || report.assigned_staff_id || currentStatus !== 'Pending');
  const isAgentAssigned = !!(report.assigned_staff_id || report.staff_name);
  const isInProgress = currentStatus === 'In Progress' || currentStatus === 'Completed' || currentStatus === 'Solved';
  const isCompleted = currentStatus === 'Completed' || currentStatus === 'Pending Verification' || currentStatus === 'Solved';
  const isSolved = currentStatus === 'Solved';

  // Amazon-Style Stepper Items
  const steps = [
    {
      id: 1,
      title: 'Complaint Registered',
      description: `Logged at ${report.address ? report.address.split('\n')[0] : 'GPS location'}`,
      timestamp: formatDateTime(report.created_at),
      status: 'completed',
      icon: 'document-text'
    },
    {
      id: 2,
      title: 'Observed by Administration',
      description: isObserved 
        ? `Observed by ${report.district || 'District'} Municipal Office`
        : 'In administrative review queue...',
      timestamp: report.reviewed_at 
        ? formatDateTime(report.reviewed_at) 
        : (isObserved ? 'Observed & Acknowledged' : 'Awaiting review'),
      status: isObserved ? 'completed' : 'current',
      icon: 'eye'
    },
    {
      id: 3,
      title: 'Field Agent Assigned',
      description: isAgentAssigned 
        ? `Assigned to Agent ${report.staff_name} (${report.staff_department || report.department || 'Duty Staff'})`
        : 'Dispatching nearest available field staff in your mandal...',
      timestamp: report.progress_at 
        ? formatDateTime(report.progress_at) 
        : (isAgentAssigned ? 'Agent Assigned on Duty' : 'Pending assignment'),
      status: isAgentAssigned ? 'completed' : (isObserved ? 'current' : 'pending'),
      icon: 'person-circle'
    },
    {
      id: 4,
      title: 'Work in Progress',
      description: isInProgress 
        ? 'Field agent is actively working to resolve the issue'
        : 'Will start once agent reaches site',
      timestamp: report.progress_at 
        ? formatDateTime(report.progress_at) 
        : (isInProgress ? 'In Progress' : 'Pending'),
      status: isCompleted ? 'completed' : (isInProgress ? 'current' : 'pending'),
      icon: 'hammer'
    },
    {
      id: 5,
      title: 'Work Completed with Proof',
      description: isCompleted 
        ? 'Resolution proof submitted by agent. Please review.'
        : 'Awaiting completion proof upload',
      timestamp: report.completed_at ? formatDateTime(report.completed_at) : (isCompleted ? 'Proof ready' : 'Pending'),
      status: isSolved ? 'completed' : (isCompleted ? 'current' : 'pending'),
      icon: 'camera'
    },
    {
      id: 6,
      title: 'Citizen Verified & Closed',
      description: isSolved 
        ? 'Confirmed by you (+40 Civic Points earned)'
        : 'Awaiting your confirmation to close ticket',
      timestamp: report.solved_at ? formatDateTime(report.solved_at) : (isSolved ? 'Confirmed' : 'Awaiting Confirmation'),
      status: isSolved ? 'completed' : 'pending',
      icon: 'checkmark-circle'
    }
  ];

  // Citizen confirmation handler (+40 coins)
  const handleMarkCompleted = async () => {
    setIsUpdating(true);
    try {
      await axios.put(`${API_URL}/reports/${report.id}/complete`, {}, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      setCurrentStatus('Solved');
      setShowSuccessModal(true);
      fetchLiveStatus();
    } catch (e) {
      Alert.alert('Error', 'Failed to confirm resolution.');
    } finally {
      setIsUpdating(false);
    }
  };

  // Citizen reopen handler
  const handleReopen = async () => {
    setIsUpdating(true);
    try {
      await axios.put(`${API_URL}/reports/${report.id}/reopen`, {}, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      setCurrentStatus('Pending');
      Alert.alert('Ticket Reopened', 'The district office has been notified that the issue remains unresolved.');
      fetchLiveStatus();
    } catch (e) {
      Alert.alert('Error', 'Failed to reopen report.');
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <>
      <SafeAreaView style={styles.container}>
        {/* Navigation Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconButton}>
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <View style={{ alignItems: 'center' }}>
            <Text style={styles.headerTitle}>Live Complaint Tracker</Text>
            <View style={styles.livePill}>
              <View style={styles.pulsingLiveDot} />
              <Text style={styles.livePillText}>LIVE UPDATES ACTIVE</Text>
            </View>
          </View>
          <TouchableOpacity onPress={() => fetchLiveStatus(true)} style={styles.iconButton}>
            <Ionicons name="refresh" size={20} color="#0f172a" />
          </TouchableOpacity>
        </View>

        <ScrollView 
          contentContainerStyle={styles.content} 
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => fetchLiveStatus(true)} />}
        >
          {/* Hero Status Banner (Amazon Style) */}
          <View style={[
            styles.heroCard,
            isSolved ? styles.heroCardSolved : isCompleted ? styles.heroCardCompleted : isInProgress ? styles.heroCardProgress : styles.heroCardPending
          ]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={styles.heroCategory}>#{report.id} • {report.category}</Text>
              <View style={[
                styles.heroStatusBadge,
                isSolved ? styles.badgeSolved : isCompleted ? styles.badgeCompleted : isInProgress ? styles.badgeProgress : styles.badgePending
              ]}>
                <Text style={[
                  styles.heroStatusText,
                  isSolved ? styles.textSolved : isCompleted ? styles.textCompleted : isInProgress ? styles.textProgress : styles.textPending
                ]}>
                  ● {currentStatus}
                </Text>
              </View>
            </View>

            <Text style={styles.heroHeadline}>
              {isSolved ? 'Issue Solved & Closed ✅' :
               isCompleted ? 'Work Completed — Awaiting Your Confirmation 📸' :
               isAgentAssigned ? 'Field Agent Assigned & Dispatched 👷' :
               isObserved ? 'Observed by Administration 👁️' :
               'Complaint Registered & Queued ⏳'}
            </Text>

            <Text style={styles.heroSubtitle}>
              {isSolved ? 'Confirmed by you. Thank you for making our community cleaner and safer!' :
               isCompleted ? 'The field officer has submitted photographic proof of repair. Please inspect and confirm.' :
               isAgentAssigned ? `Duty Officer Agent ${report.staff_name} has been assigned and dispatched to your GPS location.` :
               isObserved ? `District Municipal Office (${report.district || 'District'}) has observed and verified this complaint.` :
               'AI has verified the issue and forwarded it to the municipal department for officer assignment.'}
            </Text>

            <View style={styles.heroLocationRow}>
              <Ionicons name="location-sharp" size={14} color="#64748b" />
              <Text style={styles.heroLocationText} numberOfLines={2}>
                {report.address || 'Pinned GPS Location'}
                {report.lat != null && report.lng != null
                  ? ` • (${Number(report.lat).toFixed(6)}, ${Number(report.lng).toFixed(6)})`
                  : ''}
              </Text>
              {report.lat != null && report.lng != null && (
                <TouchableOpacity
                  onPress={() => Linking.openURL(`https://www.google.com/maps?q=${report.lat},${report.lng}`)}
                  style={{ marginLeft: 8, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: '#ECFDF5', borderRadius: 999 }}
                >
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#059669' }}>Map Pin</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* Assigned Officer Card (Strictly NO contact number shown for safety) */}
          {isAgentAssigned ? (
            <View style={styles.officerCard}>
              <View style={styles.officerHeader}>
                <View style={styles.officerAvatar}>
                  <Ionicons name="person" size={24} color="#15803d" />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.officerName}>Agent {report.staff_name}</Text>
                    <View style={styles.verifiedBadge}>
                      <Ionicons name="shield-checkmark" size={13} color="#16a34a" />
                      <Text style={styles.verifiedText}>Official Staff</Text>
                    </View>
                  </View>
                  <Text style={styles.officerDept}>🏢 {report.staff_department || report.department}</Text>
                  <Text style={styles.officerDistrict}>📍 {report.staff_district || report.district || 'Andhra Pradesh'}</Text>
                </View>
              </View>

              <View style={styles.officerDivider} />

              <View style={styles.officerFooter}>
                <View style={styles.statusPill}>
                  <View style={styles.pulsingGreenDot} />
                  <Text style={styles.statusPillText}>Assigned on Duty & Dispatched</Text>
                </View>
                <Text style={styles.privacyNotice}>
                  🔒 Official staff privacy protected • Status managed via municipal dispatch
                </Text>
              </View>
            </View>
          ) : (
            <View style={styles.awaitingOfficerCard}>
              <View style={styles.awaitingIcon}>
                <Ionicons name="time-outline" size={26} color="#d97706" />
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.awaitingTitle}>
                  {isObserved ? 'Observed • Awaiting Officer Dispatch' : 'Awaiting Administrative Review'}
                </Text>
                <Text style={styles.awaitingSubtitle}>
                  {isObserved 
                    ? `The ${report.district || 'District'} Municipal Office has acknowledged this ticket and is assigning the nearest duty worker.`
                    : 'Your ticket is in the administrative queue and will be acknowledged shortly.'}
                </Text>
              </View>
            </View>
          )}

          {/* Amazon-Style Visual Delivery Stepper */}
          <View style={styles.timelineCard}>
            <Text style={styles.sectionTitle}>Live Tracking Timeline</Text>
            
            <View style={styles.timelineList}>
              {steps.map((s, idx) => {
                const isCompletedStep = s.status === 'completed';
                const isCurrentStep = s.status === 'current';
                const isLast = idx === steps.length - 1;

                return (
                  <View key={s.id} style={styles.timelineItem}>
                    {/* Left Icon and Connecting Line */}
                    <View style={styles.timelineLeft}>
                      <View style={[
                        styles.timelineCircle,
                        isCompletedStep ? styles.circleCompleted : isCurrentStep ? styles.circleCurrent : styles.circlePending
                      ]}>
                        <Ionicons 
                          name={isCompletedStep ? 'checkmark' : s.icon} 
                          size={14} 
                          color={isCompletedStep ? '#ffffff' : isCurrentStep ? '#15803d' : '#94a3b8'} 
                        />
                      </View>
                      {!isLast && (
                        <View style={[
                          styles.timelineLine,
                          isCompletedStep ? styles.lineCompleted : styles.linePending
                        ]} />
                      )}
                    </View>

                    {/* Right Content */}
                    <View style={styles.timelineContent}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={[
                          styles.timelineTitle,
                          isCompletedStep ? styles.titleCompleted : isCurrentStep ? styles.titleCurrent : styles.titlePending
                        ]}>
                          {s.title}
                        </Text>
                        {isCurrentStep && (
                          <View style={styles.activeTag}>
                            <Text style={styles.activeTagText}>CURRENT</Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.timelineDesc}>{s.description}</Text>
                      {s.timestamp ? (
                        <Text style={styles.timelineTimestamp}>🕒 {s.timestamp}</Text>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>
          </View>

          {/* Photo Evidence Section */}
          <View style={styles.photosCard}>
            <Text style={styles.sectionTitle}>Photographic Evidence</Text>

            {/* Citizen Original Uploaded Photo */}
            {report.image_url && (
              <View style={styles.photoBlock}>
                <View style={styles.photoHeader}>
                  <Text style={styles.photoLabel}>📷 Your Reported Problem Photo</Text>
                  <Text style={styles.tapToZoom}>Tap to zoom</Text>
                </View>
                <TouchableOpacity 
                  onPress={() => setSelectedImage({ uri: report.image_url.startsWith('http') ? report.image_url : `${API_URL}${report.image_url}`, title: 'Reported Problem' })}
                  style={styles.imageWrapper}
                >
                  <Image 
                    source={{ uri: report.image_url.startsWith('http') ? report.image_url : `${API_URL}${report.image_url}` }} 
                    style={styles.evidenceImage} 
                    resizeMode="cover" 
                  />
                </TouchableOpacity>
              </View>
            )}

            {/* Field Agent Resolution Proof Photo */}
            {report.resolution_image_url && (
              <View style={[styles.photoBlock, { marginTop: 16 }]}>
                <View style={styles.photoHeader}>
                  <Text style={[styles.photoLabel, { color: '#15803d' }]}>✅ Field Officer Resolution Proof</Text>
                  <Text style={styles.tapToZoom}>Tap to zoom</Text>
                </View>
                <TouchableOpacity 
                  onPress={() => setSelectedImage({ uri: report.resolution_image_url.startsWith('http') ? report.resolution_image_url : `${API_URL}${report.resolution_image_url}`, title: 'Agent Resolution Proof' })}
                  style={[styles.imageWrapper, { borderColor: '#16a34a' }]}
                >
                  <Image 
                    source={{ uri: report.resolution_image_url.startsWith('http') ? report.resolution_image_url : `${API_URL}${report.resolution_image_url}` }} 
                    style={styles.evidenceImage} 
                    resizeMode="cover" 
                  />
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Citizen Confirmation Action Bar */}
          {isCompleted && !isSolved && (
            <View style={styles.confirmationCard}>
              <View style={styles.confirmationIcon}>
                <Ionicons name="help-circle" size={32} color="#16a34a" />
              </View>
              <Text style={styles.confirmationTitle}>Did the municipality fix this issue?</Text>
              <Text style={styles.confirmationSubtitle}>
                Please check the resolution photo above. Once confirmed, this ticket will close and you will receive +40 Civic Points!
              </Text>
              <View style={styles.actionRow}>
                <TouchableOpacity 
                  style={[styles.actionBtn, styles.solvedBtn]} 
                  onPress={handleMarkCompleted}
                  disabled={isUpdating}
                >
                  <Text style={styles.actionBtnText}>{isUpdating ? 'Confirming...' : 'Yes, Solved (+40 pts)'}</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={[styles.actionBtn, styles.pendingBtn]} 
                  onPress={handleReopen}
                  disabled={isUpdating}
                >
                  <Text style={[styles.actionBtnText, styles.pendingBtnText]}>{isUpdating ? 'Waiting...' : 'No, Still Pending'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {isSolved && (
            <View style={styles.solvedCard}>
              <Ionicons name="checkmark-done-circle" size={36} color="#16a34a" />
              <Text style={styles.solvedTitle}>Ticket Successfully Resolved</Text>
              <Text style={styles.solvedSubtitle}>
                Verified and confirmed. You earned +40 Civic Points for contributing to your community.
              </Text>
            </View>
          )}

        </ScrollView>

        {/* Full-Screen Image Modal */}
        <Modal visible={!!selectedImage} transparent={true} onRequestClose={() => setSelectedImage(null)}>
          <SafeAreaView style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.95)' }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20 }}>
              <Text style={{ color: '#ffffff', fontSize: 16, fontWeight: '700' }}>
                {selectedImage?.title || 'Photo Evidence'}
              </Text>
              <TouchableOpacity onPress={() => setSelectedImage(null)} style={{ padding: 6 }}>
                <Ionicons name="close" size={28} color="#ffffff" />
              </TouchableOpacity>
            </View>
            {selectedImage && (
              <Image 
                source={{ uri: selectedImage.uri }} 
                style={{ flex: 1, width: '100%' }} 
                resizeMode="contain" 
              />
            )}
          </SafeAreaView>
        </Modal>

        {/* Success Modal */}
        <Modal visible={showSuccessModal} transparent={true} animationType="fade">
          <View style={styles.modalOverlay}>
            <Animatable.View animation="zoomIn" style={styles.modalContent}>
              <View style={styles.modalIconContainer}>
                <Ionicons name="star" size={48} color="#f59e0b" />
              </View>
              <Text style={styles.modalTitle}>Outstanding!</Text>
              <Text style={styles.modalText}>
                You confirmed the resolution and earned an extra{' '}
                <Text style={{ fontWeight: 'bold', color: '#f59e0b' }}>+40 Civic Points</Text>!
              </Text>
              <TouchableOpacity 
                style={styles.modalButton}
                onPress={() => {
                  setShowSuccessModal(false);
                  navigation.goBack();
                }}
              >
                <Text style={styles.modalButtonText}>Claim Points</Text>
              </TouchableOpacity>
            </Animatable.View>
          </View>
        </Modal>

      </SafeAreaView>
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  iconButton: {
    padding: 8,
    borderRadius: 8,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    marginTop: 2,
  },
  pulsingLiveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10b981',
    marginRight: 5,
  },
  livePillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.5,
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },

  // Hero Card Styles
  heroCard: {
    padding: 18,
    borderRadius: 16,
    marginBottom: 16,
    borderWidth: 1,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
  },
  heroCardPending: { backgroundColor: '#ffffff', borderColor: '#fed7aa' },
  heroCardProgress: { backgroundColor: '#ffffff', borderColor: '#fed7aa' },
  heroCardCompleted: { backgroundColor: '#ffffff', borderColor: '#bbf7d0' },
  heroCardSolved: { backgroundColor: '#ffffff', borderColor: '#bbf7d0' },

  heroCategory: { fontSize: 13, fontWeight: '700', color: '#64748b' },
  heroStatusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  badgePending: { backgroundColor: '#fef3c7' },
  badgeProgress: { backgroundColor: '#ffedd5' },
  badgeCompleted: { backgroundColor: '#dcfce7' },
  badgeSolved: { backgroundColor: '#dcfce7' },

  heroStatusText: { fontSize: 12, fontWeight: '800' },
  textPending: { color: '#d97706' },
  textProgress: { color: '#ea580c' },
  textCompleted: { color: '#16a34a' },
  textSolved: { color: '#15803d' },

  heroHeadline: { fontSize: 18, fontWeight: '800', color: '#0f172a', marginTop: 10, marginBottom: 6 },
  heroSubtitle: { fontSize: 13, color: '#475569', lineHeight: 19, marginBottom: 12 },
  heroLocationRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  heroLocationText: { fontSize: 12, color: '#64748b', fontWeight: '500' },

  // Officer Card Styles (NO contact numbers shown)
  officerCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
  },
  officerHeader: { flexDirection: 'row', alignItems: 'center' },
  officerAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#dcfce7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  officerName: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  verifiedText: { fontSize: 10, fontWeight: '700', color: '#16a34a' },
  officerDept: { fontSize: 12, color: '#475569', marginTop: 2, fontWeight: '600' },
  officerDistrict: { fontSize: 11, color: '#64748b', marginTop: 2 },
  officerDivider: { height: 1, backgroundColor: '#f1f5f9', marginVertical: 12 },
  officerFooter: { gap: 8 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#f0fdf4',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  pulsingGreenDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#16a34a',
    marginRight: 6,
  },
  statusPillText: { fontSize: 11, fontWeight: '700', color: '#15803d' },
  privacyNotice: { fontSize: 10, color: '#94a3b8', fontStyle: 'italic' },

  // Awaiting Officer Card
  awaitingOfficerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fffbeb',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#fef3c7',
  },
  awaitingIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#fef3c7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  awaitingTitle: { fontSize: 14, fontWeight: '700', color: '#92400e' },
  awaitingSubtitle: { fontSize: 12, color: '#b45309', marginTop: 3, lineHeight: 17 },

  // Timeline Card
  timelineCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0f172a', marginBottom: 16 },
  timelineList: { marginTop: 4 },
  timelineItem: { flexDirection: 'row', minHeight: 64 },
  timelineLeft: { alignItems: 'center', width: 28, marginRight: 14 },
  timelineCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  circleCompleted: { backgroundColor: '#16a34a' },
  circleCurrent: { backgroundColor: '#ffffff', borderWidth: 2, borderColor: '#16a34a' },
  circlePending: { backgroundColor: '#f1f5f9', borderWidth: 2, borderColor: '#cbd5e1' },
  timelineLine: { width: 2, flex: 1, marginVertical: 2, zIndex: 1 },
  lineCompleted: { backgroundColor: '#16a34a' },
  linePending: { backgroundColor: '#e2e8f0' },
  timelineContent: { flex: 1, paddingBottom: 16 },
  timelineTitle: { fontSize: 14, fontWeight: '700', marginBottom: 2 },
  titleCompleted: { color: '#0f172a' },
  titleCurrent: { color: '#15803d' },
  titlePending: { color: '#94a3b8' },
  timelineDesc: { fontSize: 12, color: '#64748b', lineHeight: 16, marginTop: 2 },
  timelineTimestamp: { fontSize: 11, color: '#94a3b8', marginTop: 4, fontWeight: '500' },
  activeTag: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  activeTagText: { fontSize: 9, fontWeight: '800', color: '#15803d' },

  // Photos Card
  photosCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  photoBlock: {},
  photoHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  photoLabel: { fontSize: 13, fontWeight: '700', color: '#334155' },
  tapToZoom: { fontSize: 11, color: '#16a34a', fontWeight: '600' },
  imageWrapper: {
    borderRadius: 12,
    overflow: 'hidden',
    height: 180,
    backgroundColor: '#f1f5f9',
    borderWidth: 2,
    borderColor: '#e2e8f0',
  },
  evidenceImage: { width: '100%', height: '100%' },

  // Confirmation Card
  confirmationCard: {
    backgroundColor: '#f0fdf4',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    marginBottom: 20,
    borderWidth: 1.5,
    borderColor: '#86efac',
  },
  confirmationIcon: { marginBottom: 8 },
  confirmationTitle: { fontSize: 17, fontWeight: '800', color: '#14532d', textAlign: 'center' },
  confirmationSubtitle: { fontSize: 13, color: '#166534', textAlign: 'center', marginTop: 6, lineHeight: 18 },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 16, width: '100%' },
  actionBtn: { flex: 1, paddingVertical: 13, borderRadius: 10, alignItems: 'center' },
  solvedBtn: { backgroundColor: '#16a34a' },
  pendingBtn: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#cbd5e1' },
  actionBtnText: { color: '#ffffff', fontSize: 14, fontWeight: '700' },
  pendingBtnText: { color: '#475569' },

  // Solved Card
  solvedCard: {
    backgroundColor: '#f0fdf4',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  solvedTitle: { fontSize: 16, fontWeight: '800', color: '#15803d', marginTop: 8 },
  solvedSubtitle: { fontSize: 13, color: '#166534', textAlign: 'center', marginTop: 4, lineHeight: 18 },

  // Modals
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#ffffff',
    width: '82%',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    elevation: 8,
  },
  modalIconContainer: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#fef3c7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  modalTitle: { fontSize: 22, fontWeight: '800', color: '#0f172a', marginBottom: 8 },
  modalText: { fontSize: 14, color: '#475569', textAlign: 'center', lineHeight: 22, marginBottom: 20 },
  modalButton: {
    backgroundColor: '#16a34a',
    width: '100%',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalButtonText: { color: '#ffffff', fontSize: 15, fontWeight: '800' },
});

export default StatusDetailsScreen;
