import React, { useState, useContext, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Animated,
  ImageBackground,
  ActivityIndicator,
} from 'react-native';
import { AuthContext } from '../context/AuthContext';
import { Ionicons } from '@expo/vector-icons';

const SECURITY_QUESTIONS = [
  "What is the name of your first pet?",
  "In what city were you born?",
  "What is your mother's maiden name?",
  "What was your childhood nickname?",
];

const isValidEmail = (val) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((val || '').trim());

const LoginScreen = ({ navigation }) => {
  const {
    login,
    register,
    checkPhoneExists,
    sendEmailOtp,
    verifyEmailOtp,
    getSecurityQuestion,
    verifySecurityAnswer,
    resetPassword,
  } = useContext(AuthContext);

  const [isLogin, setIsLogin] = useState(false);
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [resetStep, setResetStep] = useState(1);
  const [chancesLeft, setChancesLeft] = useState(3);

  // Core Auth States
  const [identifier, setIdentifier] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Mandatory Email OTP Verification States
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [emailVerificationToken, setEmailVerificationToken] = useState(null);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);

  // Security Question States (Signup & Reset)
  const [securityQuestion, setSecurityQuestion] = useState(SECURITY_QUESTIONS[0]);
  const [securityAnswer, setSecurityAnswer] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const [fetchedQuestion, setFetchedQuestion] = useState('');

  // Animation Values
  const shakeAnimation = useRef(new Animated.Value(0)).current;
  const fadeAnimation = useRef(new Animated.Value(0)).current;
  const slideAnimation = useRef(new Animated.Value(20)).current;

  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = setTimeout(() => setResendTimer((prev) => prev - 1), 1000);
    return () => clearTimeout(t);
  }, [resendTimer]);

  // Real-time check for duplicate 10-digit phone number during Sign Up
  useEffect(() => {
    if (isLogin || isForgotPassword) {
      setPhoneError('');
      return;
    }
    const cleanPhone = identifier.trim();
    if (/^\d{10}$/.test(cleanPhone)) {
      let active = true;
      checkPhoneExists(cleanPhone).then((res) => {
        if (active) {
          setPhoneError(res.exists ? (res.message || 'Phone number already existed') : '');
        }
      });
      return () => { active = false; };
    } else {
      setPhoneError('');
    }
  }, [identifier, isLogin, isForgotPassword]);

  const triggerShake = () => {
    Animated.sequence([
      Animated.timing(shakeAnimation, { toValue: 10, duration: 100, useNativeDriver: true }),
      Animated.timing(shakeAnimation, { toValue: -10, duration: 100, useNativeDriver: true }),
      Animated.timing(shakeAnimation, { toValue: 10, duration: 100, useNativeDriver: true }),
      Animated.timing(shakeAnimation, { toValue: 0, duration: 100, useNativeDriver: true }),
    ]).start();
  };

  const triggerEntranceAnimation = () => {
    fadeAnimation.setValue(0);
    slideAnimation.setValue(18);
    Animated.parallel([
      Animated.timing(fadeAnimation, {
        toValue: 1,
        duration: 420,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnimation, {
        toValue: 0,
        duration: 420,
        useNativeDriver: true,
      }),
    ]).start();
  };

  useEffect(() => {
    triggerEntranceAnimation();
  }, [isLogin, isForgotPassword, resetStep]);

  const handleEmailChange = (text) => {
    setEmail(text);
    // Reset OTP verification whenever user alters their email address
    if (isEmailVerified || otpSent || emailVerificationToken) {
      setIsEmailVerified(false);
      setOtpSent(false);
      setOtpCode('');
      setEmailVerificationToken(null);
      setResendTimer(0);
    }
  };

  const handleSendOtp = async () => {
    const cleanPhone = identifier.trim();
    if (!/^\d{10}$/.test(cleanPhone)) {
      Alert.alert('Phone Required', 'Please enter a valid 10-digit Phone number first.');
      return;
    }
    if (phoneError) {
      Alert.alert('Already Existed', 'Phone number already existed. Please log in instead.');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) {
      Alert.alert('Invalid Email', 'Please enter a valid Email ID (e.g., name@gmail.com).');
      return;
    }

    setSendingOtp(true);
    const res = await sendEmailOtp(cleanEmail, cleanPhone);
    setSendingOtp(false);

    if (res.success) {
      setOtpSent(true);
      setOtpCode('');
      setResendTimer(60);
      Alert.alert('OTP Sent', `A 6-digit verification code has been sent to ${cleanEmail}. Check your inbox or spam folder.`);
    } else {
      Alert.alert('OTP Error', res.message);
    }
  };

  const handleVerifyOtp = async () => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanOtp = otpCode.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      Alert.alert('Invalid OTP', 'Please enter the 6-digit verification code sent to your email.');
      return;
    }

    setVerifyingOtp(true);
    const res = await verifyEmailOtp(cleanEmail, cleanOtp);
    setVerifyingOtp(false);

    if (res.success && res.emailVerificationToken) {
      setIsEmailVerified(true);
      setEmailVerificationToken(res.emailVerificationToken);
      setOtpSent(false);
      Alert.alert('Email Verified', 'Your Email ID is now verified! You can complete registration.');
    } else {
      triggerShake();
      Alert.alert('Verification Failed', res.message || 'Incorrect OTP code.');
    }
  };

  const handleLogin = async () => {
    if (!identifier.trim() || !password) {
      Alert.alert('Error', 'Please enter your Phone number / Email ID and password');
      return;
    }
    const result = await login(identifier.trim(), password);
    if (!result.success) {
      if (result.message === 'user is not registered') {
        Alert.alert('Not Registered', 'Need to create an account.');
        setIsLogin(false);
      } else {
        Alert.alert('Error', result.message || 'Invalid credentials');
      }
    }
  };

  const handleCreateAccount = async () => {
    if (!identifier || identifier.length !== 10 || !/^\d+$/.test(identifier)) {
      Alert.alert('Error', 'Please enter a valid 10-digit Phone number');
      return;
    }
    if (phoneError) {
      Alert.alert('Already Existed', 'Phone number already existed. Please log in instead.');
      return;
    }
    if (!isValidEmail(email)) {
      Alert.alert('Error', 'Please enter a valid Email ID');
      return;
    }
    if (!isEmailVerified || !emailVerificationToken) {
      Alert.alert(
        'Email Verification Required',
        'Verifying your Email ID with OTP is mandatory before registering. Tap "Send OTP" next to your Email ID.'
      );
      return;
    }
    if (!password || password.length < 6) {
      Alert.alert('Error', 'Password must be at least 6 characters');
      return;
    }
    if (!securityAnswer.trim()) {
      Alert.alert('Error', 'Please provide an answer to the security question');
      return;
    }

    const res = await register(
      identifier.trim(),
      email.trim().toLowerCase(),
      emailVerificationToken,
      password,
      securityQuestion,
      securityAnswer
    );
    if (res.success) {
      Alert.alert('Success', 'Account created with verified email! Please log in.');
      setIsLogin(true);
      setPassword('');
      setSecurityAnswer('');
      setOtpCode('');
      setOtpSent(false);
      setIsEmailVerified(false);
      setEmailVerificationToken(null);
    } else {
      Alert.alert('Registration Error', res.message);
    }
  };

  const handleGetQuestion = async () => {
    if (!identifier.trim()) {
      Alert.alert('Error', 'Please enter your Phone number or Email ID');
      return;
    }
    const res = await getSecurityQuestion(identifier.trim());
    if (res.success) {
      setFetchedQuestion(res.question);
      setChancesLeft(3);
      setResetStep(2);
    } else {
      Alert.alert('Error', res.message);
    }
  };

  const handleVerifyAnswer = async () => {
    if (!securityAnswer.trim()) {
      Alert.alert('Error', 'Please enter your answer');
      return;
    }
    const res = await verifySecurityAnswer(identifier.trim(), securityAnswer);
    if (res.success) {
      setResetStep(3);
    } else {
      triggerShake();
      const newChances = chancesLeft - 1;
      setChancesLeft(newChances);

      if (newChances <= 0) {
        Alert.alert('Blocked', 'You have exhausted all attempts. Please try again later.');
        setIsForgotPassword(false);
        setResetStep(1);
        setSecurityAnswer('');
      } else {
        Alert.alert('Incorrect Answer', `Wrong answer! You have ${newChances} chance(s) left.`);
      }
    }
  };

  const handleResetPassword = async () => {
    if (!password || password.length < 6) {
      Alert.alert('Error', 'New password must be at least 6 characters');
      return;
    }

    const res = await resetPassword(identifier.trim(), password);
    if (res.success) {
      Alert.alert('Success', 'Password reset successfully! You can now log in.');
      setIsForgotPassword(false);
      setIsLogin(true);
      setPassword('');
      setSecurityAnswer('');
      setResetStep(1);
    } else {
      Alert.alert('Error', res.message);
    }
  };

  const switchMode = (loginMode) => {
    setIsForgotPassword(false);
    setIsLogin(loginMode);
    setPassword('');
    setSecurityAnswer('');
  };

  const renderForgotPassword = () => {
    return (
      <View style={styles.form}>
        {resetStep === 1 && (
          <Animated.View style={{ opacity: fadeAnimation, transform: [{ translateY: slideAnimation }] }}>
            <View style={styles.inputWrapper}>
              <Ionicons name="person-outline" size={20} color="#64748B" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Phone number or Email ID"
                placeholderTextColor="#94A3B8"
                value={identifier}
                onChangeText={setIdentifier}
                autoCapitalize="none"
              />
            </View>
            <TouchableOpacity style={styles.button} onPress={handleGetQuestion} activeOpacity={0.85}>
              <Text style={styles.buttonText}>Get Security Question</Text>
            </TouchableOpacity>
          </Animated.View>
        )}

        {resetStep === 2 && (
          <Animated.View style={{ opacity: fadeAnimation, transform: [{ translateY: slideAnimation }] }}>
            <Text style={styles.questionText}>Security Question:</Text>
            <Text style={styles.questionBold}>{fetchedQuestion}</Text>

            <Animated.View style={[styles.inputWrapper, { transform: [{ translateX: shakeAnimation }] }]}>
              <Ionicons name="shield-checkmark-outline" size={20} color="#64748B" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Your Answer"
                placeholderTextColor="#94A3B8"
                value={securityAnswer}
                onChangeText={setSecurityAnswer}
                autoCapitalize="none"
              />
            </Animated.View>
            <Text style={styles.chancesText}>Chances left: {chancesLeft}</Text>

            <TouchableOpacity style={styles.button} onPress={handleVerifyAnswer} activeOpacity={0.85}>
              <Text style={styles.buttonText}>Verify Answer</Text>
            </TouchableOpacity>
          </Animated.View>
        )}

        {resetStep === 3 && (
          <Animated.View style={{ opacity: fadeAnimation, transform: [{ translateY: slideAnimation }] }}>
            <Text style={styles.successText}>Answer verified! Create a new password.</Text>
            <View style={styles.inputWrapper}>
              <Ionicons name="lock-closed-outline" size={20} color="#64748B" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="New Password"
                placeholderTextColor="#94A3B8"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeIcon}>
                <Ionicons name={showPassword ? 'eye-outline' : 'eye-off-outline'} size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.button} onPress={handleResetPassword} activeOpacity={0.85}>
              <Text style={styles.buttonText}>Update Password</Text>
            </TouchableOpacity>
          </Animated.View>
        )}

        <TouchableOpacity
          style={styles.cancelButton}
          onPress={() => {
            setIsForgotPassword(false);
            setResetStep(1);
          }}
        >
          <Text style={styles.cancelButtonText}>Cancel & Back to Login</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Modern Hero Banner Top */}
          <ImageBackground
            source={require('../../assets/civic_hero_banner.jpg')}
            style={styles.heroTop}
            resizeMode="cover"
          >
            <View style={styles.heroOverlay}>
              <View style={styles.brandBadge}>
                <Ionicons name="location" size={26} color="#FFFFFF" />
              </View>
              <Text style={styles.brandTitle}>AP Civic Reporter</Text>
              <Text style={styles.brandSubtitle}>AI-Powered Citizen Action Portal</Text>
            </View>
          </ImageBackground>

          {/* Elevated Rounded Auth Card */}
          <View style={styles.authCard}>
            {!isForgotPassword && (
              <View style={styles.segmentedTrack}>
                <TouchableOpacity
                  style={[styles.segmentBtn, !isLogin && styles.segmentBtnActive]}
                  onPress={() => switchMode(false)}
                >
                  <Text style={[styles.segmentText, !isLogin && styles.segmentTextActive]}>Sign Up</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.segmentBtn, isLogin && styles.segmentBtnActive]}
                  onPress={() => switchMode(true)}
                >
                  <Text style={[styles.segmentText, isLogin && styles.segmentTextActive]}>Log In</Text>
                </TouchableOpacity>
              </View>
            )}

            <Animated.View style={{ opacity: fadeAnimation, transform: [{ translateY: slideAnimation }] }}>
              <Text style={styles.welcomeText}>
                {isForgotPassword
                  ? resetStep === 3
                    ? 'Set New Password'
                    : 'Recover Account'
                  : isLogin
                  ? 'Welcome Back!'
                  : 'Create Citizen Account'}
              </Text>
              <Text style={styles.subText}>
                {isForgotPassword
                  ? resetStep === 1
                    ? 'Enter your registered Phone number or Email ID'
                    : resetStep === 2
                    ? 'Answer your security question'
                    : 'Choose a secure password'
                  : isLogin
                  ? 'Sign in with your Phone number or verified Email ID'
                  : 'Phone number + verified Email ID (OTP required)'}
              </Text>
            </Animated.View>

            {isForgotPassword ? (
              renderForgotPassword()
            ) : (
              <Animated.View style={[styles.form, { opacity: fadeAnimation, transform: [{ translateY: slideAnimation }] }]}>
                {/* Phone / Login Identifier */}
                <View style={[styles.inputWrapper, !isLogin && phoneError ? styles.errorInputWrapper : null]}>
                  <Ionicons
                    name={isLogin ? 'person-outline' : 'call-outline'}
                    size={20}
                    color={!isLogin && phoneError ? '#DC2626' : '#64748B'}
                    style={styles.inputIcon}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder={isLogin ? 'Phone number or Email ID' : '10-digit Phone number'}
                    placeholderTextColor="#94A3B8"
                    value={identifier}
                    onChangeText={setIdentifier}
                    keyboardType={isLogin ? 'default' : 'numeric'}
                    maxLength={isLogin ? undefined : 10}
                    autoCapitalize="none"
                  />
                </View>

                {!isLogin && phoneError ? (
                  <View style={styles.phoneErrorBanner}>
                    <Ionicons name="alert-circle" size={16} color="#DC2626" />
                    <Text style={styles.phoneErrorText}>{phoneError}. Please log in instead.</Text>
                  </View>
                ) : null}

                {!isLogin && (
                  <>
                    {/* Mandatory Email ID + OTP Verification */}
                    <View style={styles.emailLabelRow}>
                      <Text style={styles.label}>Email ID (Mandatory OTP Verification)</Text>
                      {isEmailVerified && (
                        <View style={styles.verifiedPill}>
                          <Ionicons name="checkmark-circle" size={13} color="#15803D" />
                          <Text style={styles.verifiedPillText}>Verified</Text>
                        </View>
                      )}
                    </View>

                    <View style={[styles.inputWrapper, isEmailVerified && styles.verifiedInputWrapper]}>
                      <Ionicons
                        name="mail-outline"
                        size={20}
                        color={isEmailVerified ? '#059669' : '#64748B'}
                        style={styles.inputIcon}
                      />
                      <TextInput
                        style={styles.input}
                        placeholder="Enter your Email ID"
                        placeholderTextColor="#94A3B8"
                        value={email}
                        onChangeText={handleEmailChange}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                      />
                      {!isEmailVerified ? (
                        <TouchableOpacity
                          style={[
                            styles.sendOtpBtn,
                            (sendingOtp || resendTimer > 0) && styles.sendOtpBtnDisabled,
                          ]}
                          onPress={handleSendOtp}
                          disabled={sendingOtp || resendTimer > 0}
                          activeOpacity={0.8}
                        >
                          {sendingOtp ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <Text style={styles.sendOtpText}>
                              {resendTimer > 0 ? `${resendTimer}s` : otpSent ? 'Resend' : 'Send OTP'}
                            </Text>
                          )}
                        </TouchableOpacity>
                      ) : (
                        <View style={styles.verifiedCheckIcon}>
                          <Ionicons name="shield-checkmark" size={20} color="#059669" />
                        </View>
                      )}
                    </View>

                    {/* Inline 6-digit Email OTP Box */}
                    {otpSent && !isEmailVerified && (
                      <Animated.View style={[styles.otpBox, { transform: [{ translateX: shakeAnimation }] }]}>
                        <View style={styles.otpHeaderRow}>
                          <Ionicons name="mail-unread-outline" size={16} color="#065F46" />
                          <Text style={styles.otpPrompt}>
                            Enter 6-digit OTP sent to {email.trim().toLowerCase()}
                          </Text>
                        </View>
                        <View style={styles.otpInputRow}>
                          <TextInput
                            style={styles.otpInput}
                            placeholder="6-digit OTP"
                            placeholderTextColor="#94A3B8"
                            value={otpCode}
                            onChangeText={setOtpCode}
                            keyboardType="numeric"
                            maxLength={6}
                          />
                          <TouchableOpacity
                            style={[styles.verifyOtpBtn, verifyingOtp && { opacity: 0.7 }]}
                            onPress={handleVerifyOtp}
                            disabled={verifyingOtp}
                            activeOpacity={0.85}
                          >
                            {verifyingOtp ? (
                              <ActivityIndicator size="small" color="#FFFFFF" />
                            ) : (
                              <Text style={styles.verifyOtpText}>Verify OTP</Text>
                            )}
                          </TouchableOpacity>
                        </View>
                      </Animated.View>
                    )}

                    {/* Security Question */}
                    <Text style={styles.label}>Security Question (for Password Reset)</Text>
                    <TouchableOpacity style={styles.dropdownBtn} onPress={() => setShowDropdown(!showDropdown)}>
                      <Text style={styles.dropdownTxt} numberOfLines={1}>{securityQuestion}</Text>
                      <Ionicons name={showDropdown ? 'chevron-up' : 'chevron-down'} size={20} color="#64748B" />
                    </TouchableOpacity>

                    {showDropdown && (
                      <View style={styles.dropdownList}>
                        {SECURITY_QUESTIONS.map((q, idx) => (
                          <TouchableOpacity
                            key={idx}
                            style={styles.dropdownItem}
                            onPress={() => {
                              setSecurityQuestion(q);
                              setShowDropdown(false);
                            }}
                          >
                            <Text style={styles.dropdownItemTxt}>{q}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}

                    <View style={styles.inputWrapper}>
                      <Ionicons name="shield-checkmark-outline" size={20} color="#64748B" style={styles.inputIcon} />
                      <TextInput
                        style={styles.input}
                        placeholder="Your Answer"
                        placeholderTextColor="#94A3B8"
                        value={securityAnswer}
                        onChangeText={setSecurityAnswer}
                        autoCapitalize="none"
                      />
                    </View>
                  </>
                )}

                <View style={styles.inputWrapper}>
                  <Ionicons name="lock-closed-outline" size={20} color="#64748B" style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    placeholder="Password (min 6 characters)"
                    placeholderTextColor="#94A3B8"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                  />
                  <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeIcon}>
                    <Ionicons name={showPassword ? 'eye-outline' : 'eye-off-outline'} size={20} color="#64748B" />
                  </TouchableOpacity>
                </View>

                {isLogin && (
                  <TouchableOpacity
                    onPress={() => {
                      setIsForgotPassword(true);
                      setResetStep(1);
                      setSecurityAnswer('');
                      setPassword('');
                    }}
                  >
                    <Text style={styles.forgotPassword}>Forgot Password?</Text>
                  </TouchableOpacity>
                )}

                {!isLogin && !isEmailVerified && (
                  <View style={styles.verifyRequiredBanner}>
                    <Ionicons name="information-circle-outline" size={16} color="#B45309" />
                    <Text style={styles.verifyRequiredText}>
                      Complete Email OTP verification above to unlock Create Account.
                    </Text>
                  </View>
                )}

                <TouchableOpacity
                  style={[styles.button, !isLogin && !isEmailVerified && styles.buttonLocked]}
                  onPress={isLogin ? handleLogin : handleCreateAccount}
                  activeOpacity={0.85}
                >
                  <Text style={styles.buttonText}>{isLogin ? 'Sign In' : 'Create Account'}</Text>
                  <Ionicons
                    name={!isLogin && !isEmailVerified ? 'lock-closed' : 'arrow-forward'}
                    size={18}
                    color="#FFFFFF"
                    style={{ marginLeft: 8 }}
                  />
                </TouchableOpacity>
              </Animated.View>
            )}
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
    paddingBottom: 30,
  },
  heroTop: {
    height: 195,
    width: '100%',
    backgroundColor: '#064E3B',
  },
  heroOverlay: {
    flex: 1,
    backgroundColor: 'rgba(6, 78, 59, 0.45)',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingBottom: 22,
  },
  brandBadge: {
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: 'rgba(16, 185, 129, 0.35)',
    borderWidth: 1.5,
    borderColor: '#34D399',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  brandTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.4,
  },
  brandSubtitle: {
    fontSize: 13,
    color: '#D1FAE5',
    fontWeight: '600',
    marginTop: 2,
  },
  authCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    marginTop: -26,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 22,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 6,
  },
  segmentedTrack: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 14,
    padding: 4,
    marginBottom: 20,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 11,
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
    fontSize: 14,
    fontWeight: '700',
    color: '#64748B',
  },
  segmentTextActive: {
    color: '#059669',
  },
  welcomeText: {
    fontSize: 21,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 4,
  },
  subText: {
    fontSize: 13,
    color: '#64748B',
    marginBottom: 18,
  },
  form: {
    width: '100%',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 14,
    marginBottom: 14,
    backgroundColor: '#F8FAFC',
    height: 52,
  },
  verifiedInputWrapper: {
    borderColor: '#10B981',
    backgroundColor: '#F0FDF4',
  },
  errorInputWrapper: {
    borderColor: '#EF4444',
    backgroundColor: '#FEF2F2',
    marginBottom: 8,
  },
  phoneErrorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 14,
    gap: 6,
  },
  phoneErrorText: {
    color: '#B91C1C',
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  inputIcon: {
    paddingHorizontal: 14,
  },
  input: {
    flex: 1,
    height: '100%',
    fontSize: 15,
    color: '#0F172A',
    fontWeight: '600',
  },
  eyeIcon: {
    paddingHorizontal: 14,
    height: '100%',
    justifyContent: 'center',
  },
  emailLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    gap: 3,
  },
  verifiedPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#15803D',
  },
  sendOtpBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 14,
    height: 36,
    borderRadius: 10,
    marginRight: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendOtpBtnDisabled: {
    backgroundColor: '#94A3B8',
  },
  sendOtpText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  verifiedCheckIcon: {
    paddingRight: 14,
  },
  otpBox: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#6EE7B7',
    borderRadius: 14,
    padding: 12,
    marginBottom: 16,
  },
  otpHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  otpPrompt: {
    fontSize: 12,
    fontWeight: '700',
    color: '#065F46',
    flex: 1,
  },
  otpInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  otpInput: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#10B981',
    borderRadius: 10,
    height: 44,
    paddingHorizontal: 12,
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: 4,
    textAlign: 'center',
  },
  verifyOtpBtn: {
    backgroundColor: '#065F46',
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  verifyOtpText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  verifyRequiredBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 12,
    gap: 8,
  },
  verifyRequiredText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#92400E',
  },
  forgotPassword: {
    color: '#059669',
    textAlign: 'right',
    fontWeight: '700',
    marginBottom: 18,
    fontSize: 13.5,
  },
  button: {
    backgroundColor: '#059669',
    height: 54,
    borderRadius: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 18,
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 5,
  },
  buttonLocked: {
    backgroundColor: '#94A3B8',
    shadowOpacity: 0,
    elevation: 0,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  cancelButton: {
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  cancelButtonText: {
    color: '#475569',
    fontSize: 14.5,
    fontWeight: '700',
  },
  label: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 6,
    marginLeft: 2,
  },
  dropdownBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 14,
    marginBottom: 14,
    backgroundColor: '#F8FAFC',
    height: 52,
    paddingHorizontal: 14,
  },
  dropdownTxt: {
    fontSize: 14,
    color: '#0F172A',
    fontWeight: '600',
    flex: 1,
  },
  dropdownList: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 14,
    marginBottom: 14,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    marginTop: -6,
  },
  dropdownItem: {
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  dropdownItemTxt: {
    fontSize: 13.5,
    color: '#334155',
    fontWeight: '500',
  },
  questionText: {
    fontSize: 13,
    color: '#64748B',
    marginBottom: 4,
    textAlign: 'center',
  },
  questionBold: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 16,
    textAlign: 'center',
  },
  successText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#059669',
    marginBottom: 18,
    textAlign: 'center',
  },
  chancesText: {
    fontSize: 12.5,
    color: '#EF4444',
    fontWeight: '700',
    textAlign: 'right',
    marginTop: -6,
    marginBottom: 14,
    marginRight: 4,
  },
});

export default LoginScreen;
