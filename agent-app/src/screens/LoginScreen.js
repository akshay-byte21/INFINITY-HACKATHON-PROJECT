import React, { useState, useContext } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  SafeAreaView,
  ImageBackground,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AuthContext } from '../context/AuthContext';

const LoginScreen = () => {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const { login } = useContext(AuthContext);

  const handleLogin = async () => {
    if (!phone) return Alert.alert('Error', 'Please enter your Agent ID');
    if (!password) return Alert.alert('Error', 'Please enter your Password');
    if (phone !== password) return Alert.alert('Error', 'Invalid credentials');

    setLoading(true);
    const result = await login(phone);
    setLoading(false);
    if (!result.success) Alert.alert('Error', result.message);
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Tactical Dark-Slate Hero Banner */}
          <ImageBackground
            source={require('../../assets/agent_hero_banner.jpg')}
            style={styles.heroTop}
            resizeMode="cover"
          >
            <View style={styles.heroOverlay}>
              <View style={styles.shieldPill}>
                <Ionicons name="shield-checkmark" size={14} color="#F59E0B" />
                <Text style={styles.shieldPillText}>FIELD OPERATIONS PORTAL</Text>
              </View>
              <Text style={styles.brandTitle}>Agent Command</Text>
              <Text style={styles.brandSubtitle}>Municipal Dispatch & 10m GPS Verification</Text>
            </View>
          </ImageBackground>

          {/* Elevated Auth Card */}
          <View style={styles.authCard}>
            <Text style={styles.title}>Officer Sign In</Text>
            <Text style={styles.subtitle}>
              Enter your assigned Agent Phone ID to access district tasks.
            </Text>

            <Text style={styles.label}>Agent ID (Phone Number)</Text>
            <View style={styles.inputContainer}>
              <Ionicons name="person-circle-outline" size={22} color="#64748B" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Enter 10-digit Agent ID"
                placeholderTextColor="#94A3B8"
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                autoCapitalize="none"
              />
            </View>

            <Text style={styles.label}>Passcode</Text>
            <View style={styles.inputContainer}>
              <Ionicons name="lock-closed-outline" size={20} color="#64748B" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Enter your Password"
                placeholderTextColor="#94A3B8"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
                <Ionicons name={showPassword ? 'eye-outline' : 'eye-off-outline'} size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.button, loading && { opacity: 0.7 }]}
              onPress={handleLogin}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="log-in-outline" size={20} color="#FFFFFF" style={{ marginRight: 8 }} />
                  <Text style={styles.buttonText}>Access Command Dashboard</Text>
                </>
              )}
            </TouchableOpacity>

            <View style={styles.securityNote}>
              <Ionicons name="hardware-chip-outline" size={16} color="#10B981" />
              <Text style={styles.securityNoteText}>
                Offline SQLite sync & GPS geofence enabled automatically
              </Text>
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
  scrollContent: {
    flexGrow: 1,
    backgroundColor: '#F8FAFC',
  },
  heroTop: {
    height: 230,
    width: '100%',
    backgroundColor: '#0F172A',
  },
  heroOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingBottom: 24,
  },
  shieldPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.45)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    gap: 6,
    marginBottom: 14,
  },
  shieldPillText: {
    color: '#FCD34D',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  brandTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.4,
  },
  brandSubtitle: {
    fontSize: 13.5,
    color: '#CBD5E1',
    fontWeight: '500',
    marginTop: 4,
  },
  authCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    marginTop: -28,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 24,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 8,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 13.5,
    color: '#64748B',
    marginBottom: 24,
    lineHeight: 19,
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
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    height: 54,
    marginBottom: 18,
  },
  inputIcon: {
    paddingHorizontal: 14,
  },
  input: {
    flex: 1,
    height: '100%',
    fontSize: 15.5,
    color: '#0F172A',
    fontWeight: '600',
  },
  eyeBtn: {
    paddingHorizontal: 14,
    height: '100%',
    justifyContent: 'center',
  },
  button: {
    backgroundColor: '#059669',
    height: 56,
    borderRadius: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 6,
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 5,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  securityNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F0FDF4',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    marginTop: 22,
    gap: 8,
    borderWidth: 1,
    borderColor: '#DCFCE7',
  },
  securityNoteText: {
    fontSize: 11.5,
    color: '#166534',
    fontWeight: '600',
  },
});

export default LoginScreen;
