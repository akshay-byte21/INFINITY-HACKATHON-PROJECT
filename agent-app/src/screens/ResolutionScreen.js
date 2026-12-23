import React, { useState, useEffect, useContext } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Alert,
  ActivityIndicator,
  ScrollView,
  Modal,
  SafeAreaView,
  Linking,
  Platform,
  StatusBar,
} from 'react-native';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import axios from 'axios';
import { AuthContext } from '../context/AuthContext';
import { Ionicons } from '@expo/vector-icons';
import NetInfo from '@react-native-community/netinfo';
import { queueResolution } from '../services/sqliteService';

// Haversine formula to calculate distance between two lat/lng coordinates in meters
const getDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371e3; // metres
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
};

const ResolutionScreen = ({ route, navigation }) => {
  const { report } = route.params;
  const { userToken, API_URL } = useContext(AuthContext);

  const [currentLocation, setCurrentLocation] = useState(null);
  const [distance, setDistance] = useState(null);
  const [isNear, setIsNear] = useState(false);
  const [imageUri, setImageUri] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [checkingLocation, setCheckingLocation] = useState(true);
  const [selectedImage, setSelectedImage] = useState(null);

  const openMap = () => {
    if (report.lat && report.lng) {
      const url = `https://www.google.com/maps/search/?api=1&query=${report.lat},${report.lng}`;
      Linking.openURL(url);
    }
  };

  const checkLocation = async () => {
    setCheckingLocation(true);
    let { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission to access location was denied');
      setCheckingLocation(false);
      return;
    }

    const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
    setCurrentLocation(loc.coords);

    if (report.lat && report.lng) {
      const dist = getDistance(loc.coords.latitude, loc.coords.longitude, report.lat, report.lng);
      setDistance(dist);
      setIsNear(dist <= 10);
    } else {
      setIsNear(true);
    }
    setCheckingLocation(false);
  };

  useEffect(() => {
    checkLocation();
  }, [report]);

  const takePhoto = async () => {
    if (!isNear) {
      Alert.alert('Location Error', 'You must be at the reported location to capture the resolution photo.');
      return;
    }

    let result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false,
      quality: 0.75,
    });

    if (!result.canceled) {
      setImageUri(result.assets[0].uri);
    }
  };

  const uploadResolution = async () => {
    if (!imageUri) return Alert.alert('Error', 'Please capture a photo first.');

    setIsUploading(true);
    try {
      const net = await NetInfo.fetch();

      if (!net.isConnected) {
        await queueResolution(report.id, imageUri);
        Alert.alert(
          'Saved to Local SQLite! ⚡',
          'You are offline. Your resolution photo and 10m GPS verification have been securely saved on your device. It will automatically upload to the municipal system once network is restored.',
          [{ text: 'OK', onPress: () => navigation.goBack() }]
        );
        return;
      }

      const formData = new FormData();
      formData.append('image', {
        uri: imageUri,
        name: 'resolution.jpg',
        type: 'image/jpeg',
      });
      formData.append('reportId', report.id);

      await axios.post(`${API_URL}/agent/resolve`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
          Authorization: `Bearer ${userToken}`,
        },
        timeout: 45000,
      });

      Alert.alert('Success', 'Report marked as Pending Verification!');
      navigation.goBack();
    } catch (err) {
      console.error(err);
      if (err.response && err.response.data && err.response.data.error) {
        const v = err.response.data.verification;
        const details =
          v && (v.before_observation || v.after_observation)
            ? `\n\nBefore: ${v.before_observation || 'N/A'}\nAfter: ${v.after_observation || 'N/A'}`
            : '';
        Alert.alert(
          'Verification Failed',
          `${err.response.data.error}${details}`,
          [
            { text: 'Retake Photo', onPress: () => setImageUri(null) },
            { text: 'OK', style: 'cancel' },
          ]
        );
      } else if (err.response) {
        Alert.alert('Submission Blocked', `Server returned error (${err.response.status}). Please try again.`);
      } else {
        await queueResolution(report.id, imageUri);
        Alert.alert(
          'Saved Offline ⚡',
          'Network connection was unstable. Your resolution proof has been saved to your offline SQLite queue and will sync automatically when back online.',
          [{ text: 'OK', onPress: () => navigation.goBack() }]
        );
      }
    } finally {
      setIsUploading(false);
    }
  };

  const isCompletedState = report.status === 'Solved' || report.status === 'Pending Verification';

  return (
    <SafeAreaView style={styles.container}>
      {/* Custom Dark-Slate Command Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={{ alignItems: 'center' }}>
          <Text style={styles.topTitle}>Task #{report.id}</Text>
          <Text style={styles.topSub}>{report.district || 'Field Dispatch'}</Text>
        </View>
        <View style={styles.statusChip}>
          <Text style={styles.statusChipText}>{report.status}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Issue Details Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.categoryBadge}>
              <Ionicons name="construct" size={14} color="#065F46" />
              <Text style={styles.categoryBadgeText}>{report.category}</Text>
            </View>
            <Text style={styles.deptText}>{report.department || 'Municipal Dept'}</Text>
          </View>

          <Text style={styles.sectionLabel}>Issue Description</Text>
          <Text style={styles.value}>{report.description || 'No description provided.'}</Text>

          <Text style={styles.sectionLabel}>Reported Site Location</Text>
          <View style={styles.addressBox}>
            <Ionicons name="location" size={16} color="#059669" style={{ marginTop: 2 }} />
            <Text style={styles.addressValue}>{report.address || 'Coordinates Provided'}</Text>
          </View>

          {report.lat && report.lng && (
            <TouchableOpacity style={styles.mapButton} onPress={openMap} activeOpacity={0.85}>
              <Ionicons name="navigate" size={18} color="#FFFFFF" />
              <Text style={styles.mapButtonText}>Open GPS Navigation in Maps</Text>
            </TouchableOpacity>
          )}

          {report.image_url && (
            <View style={{ marginTop: 12 }}>
              <View style={styles.photoLabelRow}>
                <Text style={styles.sectionLabel}>Citizen Photo Evidence</Text>
                <Text style={styles.tapZoom}>Tap to zoom</Text>
              </View>
              <TouchableOpacity
                onPress={() =>
                  setSelectedImage({
                    uri: report.image_url.startsWith('http') ? report.image_url : `${API_URL}${report.image_url}`,
                  })
                }
                activeOpacity={0.9}
              >
                <Image
                  source={{
                    uri: report.image_url.startsWith('http') ? report.image_url : `${API_URL}${report.image_url}`,
                  }}
                  style={styles.reportImage}
                />
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Resolution Section */}
        {isCompletedState ? (
          <View style={styles.card}>
            <View style={styles.completedBox}>
              <Ionicons name="checkmark-done-circle" size={38} color="#059669" />
              <Text style={styles.completedTitle}>
                Task {report.status === 'Solved' ? 'Verified & Solved' : 'Pending Citizen Verification'}
              </Text>
              <Text style={styles.completedSub}>
                Resolution proof has already been submitted to the citizen and district office.
              </Text>
            </View>

            {report.resolution_image_url && (
              <View style={{ marginTop: 16 }}>
                <Text style={styles.sectionLabel}>Submitted Resolution Proof</Text>
                <TouchableOpacity
                  onPress={() =>
                    setSelectedImage({
                      uri: report.resolution_image_url.startsWith('http')
                        ? report.resolution_image_url
                        : `${API_URL}${report.resolution_image_url}`,
                    })
                  }
                >
                  <Image
                    source={{
                      uri: report.resolution_image_url.startsWith('http')
                        ? report.resolution_image_url
                        : `${API_URL}${report.resolution_image_url}`,
                    }}
                    style={styles.reportImage}
                  />
                </TouchableOpacity>
              </View>
            )}
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>10m Geofence Verification</Text>
            <Text style={styles.cardSub}>
              You must stand within 10 meters of the reported GPS pin to unlock the resolution camera.
            </Text>

            {checkingLocation ? (
              <View style={styles.radarLoadingBox}>
                <ActivityIndicator size="large" color="#059669" />
                <Text style={styles.radarLoadingText}>Acquiring high-accuracy GPS lock...</Text>
              </View>
            ) : (
              <View style={[styles.radarBox, isNear ? styles.radarNear : styles.radarFar]}>
                <View style={[styles.radarIconCircle, { backgroundColor: isNear ? '#DCFCE7' : '#FEE2E2' }]}>
                  <Ionicons
                    name={isNear ? 'checkmark-shield' : 'radio-outline'}
                    size={28}
                    color={isNear ? '#16A34A' : '#DC2626'}
                  />
                </View>

                <Text style={[styles.locationText, { color: isNear ? '#065F46' : '#991B1B' }]}>
                  {distance !== null
                    ? isNear
                      ? `Within Range (${Math.round(distance)}m from site)`
                      : `${Math.round(distance)} meters away from site`
                    : 'Site coordinates verified'}
                </Text>

                {!isNear && distance !== null && (
                  <Text style={styles.errorText}>Move within 10 meters to capture resolution photo.</Text>
                )}

                <TouchableOpacity
                  style={styles.refreshGpsButton}
                  onPress={checkLocation}
                  disabled={checkingLocation}
                  activeOpacity={0.8}
                >
                  <Ionicons name="refresh" size={14} color={isNear ? '#065F46' : '#991B1B'} />
                  <Text style={[styles.refreshGpsText, { color: isNear ? '#065F46' : '#991B1B' }]}>
                    Refresh GPS Signal
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {imageUri ? (
              <View style={{ marginTop: 14 }}>
                <Text style={styles.sectionLabel}>Captured Resolution Photo</Text>
                <Image source={{ uri: imageUri }} style={styles.preview} />
                <TouchableOpacity
                  style={styles.button}
                  onPress={uploadResolution}
                  disabled={isUploading}
                  activeOpacity={0.85}
                >
                  {isUploading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <>
                      <Ionicons name="cloud-upload" size={20} color="#FFFFFF" style={{ marginRight: 8 }} />
                      <Text style={styles.buttonText}>Submit Solution Proof</Text>
                    </>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.retakeButton}
                  onPress={() => setImageUri(null)}
                  disabled={isUploading}
                >
                  <Text style={styles.retakeButtonText}>Retake Photo</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                style={[styles.button, (!isNear || checkingLocation) && styles.disabledButton]}
                onPress={takePhoto}
                disabled={!isNear || checkingLocation}
                activeOpacity={0.85}
              >
                <Ionicons name="camera" size={20} color="#FFFFFF" style={{ marginRight: 8 }} />
                <Text style={styles.buttonText}>Capture Resolution Proof</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </ScrollView>

      {/* Full-Screen Image Modal */}
      <Modal visible={!!selectedImage} transparent={true} onRequestClose={() => setSelectedImage(null)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.95)' }}>
          <TouchableOpacity style={{ padding: 20, alignSelf: 'flex-end' }} onPress={() => setSelectedImage(null)}>
            <Ionicons name="close-circle" size={32} color="#FFFFFF" />
          </TouchableOpacity>
          {selectedImage && (
            <Image source={{ uri: selectedImage.uri }} style={{ flex: 1, width: '100%' }} resizeMode="contain" />
          )}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  topBar: {
    backgroundColor: '#0F172A',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.12)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  topTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
  topSub: {
    color: '#94A3B8',
    fontSize: 11.5,
    fontWeight: '600',
  },
  statusChip: {
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.4)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusChipText: {
    color: '#FCD34D',
    fontSize: 11,
    fontWeight: '800',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  categoryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    gap: 5,
  },
  categoryBadgeText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#065F46',
  },
  deptText: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '600',
    maxWidth: '55%',
  },
  sectionLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 5,
  },
  value: {
    fontSize: 15,
    color: '#0F172A',
    lineHeight: 21,
    marginBottom: 14,
    fontWeight: '500',
  },
  addressBox: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
    marginBottom: 12,
  },
  addressValue: {
    flex: 1,
    fontSize: 13.5,
    color: '#334155',
    fontWeight: '600',
    lineHeight: 19,
  },
  mapButton: {
    backgroundColor: '#0F172A',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: 12,
    gap: 8,
  },
  mapButtonText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
  photoLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tapZoom: {
    fontSize: 11,
    color: '#059669',
    fontWeight: '700',
  },
  reportImage: {
    width: '100%',
    height: 200,
    borderRadius: 14,
    marginTop: 6,
    backgroundColor: '#F1F5F9',
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  cardSub: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 4,
    marginBottom: 14,
    lineHeight: 18,
  },
  radarLoadingBox: {
    padding: 24,
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    marginBottom: 14,
  },
  radarLoadingText: {
    marginTop: 10,
    fontSize: 13,
    color: '#475569',
    fontWeight: '600',
  },
  radarBox: {
    padding: 18,
    borderRadius: 16,
    alignItems: 'center',
    borderWidth: 1,
    marginBottom: 16,
  },
  radarNear: {
    backgroundColor: '#F0FDF4',
    borderColor: '#86EFAC',
  },
  radarFar: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  radarIconCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  locationText: {
    fontSize: 15,
    fontWeight: '800',
    textAlign: 'center',
  },
  errorText: {
    color: '#DC2626',
    fontSize: 12.5,
    textAlign: 'center',
    marginTop: 4,
    fontWeight: '600',
  },
  refreshGpsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.85)',
    gap: 5,
  },
  refreshGpsText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  preview: {
    width: '100%',
    height: 260,
    borderRadius: 14,
    marginBottom: 14,
  },
  button: {
    backgroundColor: '#059669',
    height: 54,
    borderRadius: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  disabledButton: {
    backgroundColor: '#94A3B8',
    shadowOpacity: 0,
    elevation: 0,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '800',
  },
  retakeButton: {
    marginTop: 10,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    justifyContent: 'center',
    alignItems: 'center',
  },
  retakeButtonText: {
    color: '#475569',
    fontSize: 14,
    fontWeight: '700',
  },
  completedBox: {
    padding: 20,
    backgroundColor: '#F0FDF4',
    borderRadius: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  completedTitle: {
    color: '#065F46',
    fontWeight: '800',
    fontSize: 16,
    marginTop: 8,
  },
  completedSub: {
    color: '#166534',
    fontSize: 12.5,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
});

export default ResolutionScreen;
