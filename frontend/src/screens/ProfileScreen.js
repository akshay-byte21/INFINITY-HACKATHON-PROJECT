import React, { useContext, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
  StatusBar,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AuthContext } from '../context/AuthContext';
import axios from 'axios';
import { useFocusEffect } from '@react-navigation/native';

const ProfileScreen = ({ navigation }) => {
  const { userToken, API_URL, logout } = useContext(AuthContext);
  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [emailVerified, setEmailVerified] = useState(false);
  const [points, setPoints] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useFocusEffect(
    React.useCallback(() => {
      fetchProfile();
    }, [])
  );

  const fetchProfile = async () => {
    try {
      const res = await axios.get(`${API_URL}/user`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      setName(res.data.name || '');
      setIdentifier(res.data.identifier || '');
      setEmail(res.data.email || '');
      setEmailVerified(!!res.data.email_verified);
      setPoints(res.data.points || 0);
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'Failed to load profile details.');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Validation Error', 'Name cannot be empty.');
      return;
    }
    setSaving(true);
    try {
      await axios.put(
        `${API_URL}/user`,
        { name },
        {
          headers: { Authorization: `Bearer ${userToken}` },
        }
      );
      Alert.alert('Success', 'Profile updated successfully!', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loaderContainer}>
        <ActivityIndicator size="large" color="#059669" />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 115 }}>
          {/* Emerald Hero Header */}
          <View style={styles.heroHeader}>
            <View style={styles.topNav}>
              <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
              </TouchableOpacity>
              <Text style={styles.headerTitle}>Citizen Profile</Text>
              <View style={{ width: 38 }} />
            </View>

            <View style={styles.avatarBlock}>
              <View style={styles.avatarCircle}>
                <Text style={styles.avatarInitial}>
                  {(name || 'C').charAt(0).toUpperCase()}
                </Text>
              </View>
              <Text style={styles.profileName}>{name || 'Citizen'}</Text>
              <Text style={styles.profileIdentifier}>{identifier}</Text>
            </View>
          </View>

          {/* Overlapping Civic Points Wallet Card */}
          <View style={styles.bodyContent}>
            <TouchableOpacity
              style={styles.pointsWalletCard}
              onPress={() => navigation.navigate('Rewards')}
              activeOpacity={0.88}
            >
              <View style={styles.pointsLeft}>
                <View style={styles.trophyCircle}>
                  <Ionicons name="star" size={24} color="#D97706" />
                </View>
                <View style={{ marginLeft: 12 }}>
                  <Text style={styles.pointsLabel}>Civic Reward Balance</Text>
                  <Text style={styles.pointsValue}>{points} Civic Points</Text>
                </View>
              </View>
              <View style={styles.redeemPill}>
                <Text style={styles.redeemPillText}>Redeem</Text>
                <Ionicons name="chevron-forward" size={14} color="#FFFFFF" />
              </View>
            </TouchableOpacity>

            {/* Profile Edit Form Card */}
            <View style={styles.card}>
              <Text style={styles.cardSectionTitle}>Personal Details</Text>

              <View style={styles.formGroup}>
                <Text style={styles.label}>Full Name</Text>
                <View style={styles.inputContainer}>
                  <Ionicons name="person-outline" size={19} color="#64748B" style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    placeholder="Enter your name"
                    value={name}
                    onChangeText={setName}
                  />
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>Registered Phone Number</Text>
                <View style={[styles.inputContainer, styles.inputDisabled]}>
                  <Ionicons name="call-outline" size={19} color="#94A3B8" style={styles.inputIcon} />
                  <TextInput
                    style={[styles.input, { color: '#94A3B8' }]}
                    value={identifier}
                    editable={false}
                  />
                  <Ionicons name="lock-closed" size={15} color="#CBD5E1" />
                </View>
                <Text style={styles.helpText}>Verified phone identifier cannot be changed.</Text>
              </View>

              {email ? (
                <View style={styles.formGroup}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <Text style={[styles.label, { marginBottom: 0 }]}>Registered Email ID</Text>
                    {emailVerified && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#DCFCE7', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 }}>
                        <Ionicons name="checkmark-circle" size={13} color="#15803D" />
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#15803D', marginLeft: 3 }}>Verified</Text>
                      </View>
                    )}
                  </View>
                  <View style={[styles.inputContainer, styles.inputDisabled]}>
                    <Ionicons name="mail-outline" size={19} color="#94A3B8" style={styles.inputIcon} />
                    <TextInput
                      style={[styles.input, { color: '#94A3B8' }]}
                      value={email}
                      editable={false}
                    />
                    <Ionicons name="lock-closed" size={15} color="#CBD5E1" />
                  </View>
                </View>
              ) : null}

              <TouchableOpacity
                style={[styles.saveButton, saving && styles.saveButtonDisabled]}
                onPress={handleSave}
                disabled={saving}
                activeOpacity={0.85}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveButtonText}>Save Changes</Text>
                )}
              </TouchableOpacity>
            </View>

            {/* Quick Security & Account Actions */}
            <View style={styles.card}>
              <Text style={styles.cardSectionTitle}>Account & Security</Text>

              <TouchableOpacity
                style={styles.menuRow}
                onPress={() => navigation.navigate('ChangePassword')}
                activeOpacity={0.75}
              >
                <View style={[styles.menuIconBox, { backgroundColor: '#EFF6FF' }]}>
                  <Ionicons name="key-outline" size={19} color="#2563EB" />
                </View>
                <Text style={styles.menuRowText}>Change Password</Text>
                <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
              </TouchableOpacity>

              <View style={styles.menuDivider} />

              <TouchableOpacity style={styles.menuRow} onPress={logout} activeOpacity={0.75}>
                <View style={[styles.menuIconBox, { backgroundColor: '#FEF2F2' }]}>
                  <Ionicons name="log-out-outline" size={19} color="#DC2626" />
                </View>
                <Text style={[styles.menuRowText, { color: '#DC2626' }]}>Log Out</Text>
                <Ionicons name="chevron-forward" size={18} color="#FCA5A5" />
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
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
  heroHeader: {
    backgroundColor: '#064E3B',
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 46,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  topNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.14)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  avatarBlock: {
    alignItems: 'center',
  },
  avatarCircle: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: '#10B981',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#A7F3D0',
    marginBottom: 10,
  },
  avatarInitial: {
    fontSize: 32,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  profileName: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  profileIdentifier: {
    fontSize: 13,
    color: '#A7F3D0',
    marginTop: 2,
    fontWeight: '600',
  },
  bodyContent: {
    paddingHorizontal: 18,
    marginTop: -26,
  },
  pointsWalletCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#FDE68A',
    shadowColor: '#D97706',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 5,
    marginBottom: 16,
  },
  pointsLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  trophyCircle: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#FEF3C7',
    justifyContent: 'center',
    alignItems: 'center',
  },
  pointsLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  pointsValue: {
    fontSize: 18,
    fontWeight: '800',
    color: '#B45309',
    marginTop: 2,
  },
  redeemPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F59E0B',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 3,
  },
  redeemPillText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  cardSectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 14,
  },
  formGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 6,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 52,
    backgroundColor: '#F8FAFC',
  },
  inputDisabled: {
    backgroundColor: '#F1F5F9',
    borderColor: '#E2E8F0',
  },
  inputIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: '#0F172A',
    fontWeight: '600',
  },
  helpText: {
    fontSize: 11.5,
    color: '#94A3B8',
    marginTop: 5,
  },
  saveButton: {
    backgroundColor: '#059669',
    borderRadius: 14,
    height: 52,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  saveButtonDisabled: {
    opacity: 0.7,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '800',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  menuIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  menuRowText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: '#1E293B',
  },
  menuDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 6,
  },
});

export default ProfileScreen;
