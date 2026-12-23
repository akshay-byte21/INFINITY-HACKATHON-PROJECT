import React, { createContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';

// Bypass localtunnel warning screen
axios.defaults.headers.common['Bypass-Tunnel-Reminder'] = 'true';
axios.defaults.headers.common['User-Agent'] = 'axios/0.21.1';

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [userToken, setUserToken] = useState(null);
  const [userData, setUserData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const API_URL = 'https://ap-municipal-admin.vercel.app';

  const getSecurityQuestion = async (identifier) => {
    try {
      const res = await axios.post(`${API_URL}/get-security-question`, { identifier });
      return { success: true, question: res.data.question };
    } catch (e) {
      console.error(e);
      return { success: false, message: e.response?.data?.error || 'Failed to fetch security question' };
    }
  };

  const verifySecurityAnswer = async (identifier, answer) => {
    try {
      const res = await axios.post(`${API_URL}/verify-security-answer`, { identifier, answer });
      return { success: true, message: res.data.message };
    } catch (e) {
      console.error(e);
      return { success: false, message: e.response?.data?.error || 'Verification failed' };
    }
  };

  const resetPassword = async (identifier, newPassword) => {
    try {
      const res = await axios.post(`${API_URL}/reset-password`, { identifier, newPassword });
      return { success: true, message: res.data.message };
    } catch (e) {
      console.error(e);
      return { success: false, message: e.response?.data?.error || 'Password reset failed' };
    }
  };

  const checkPhoneExists = async (phone) => {
    try {
      const res = await axios.post(`${API_URL}/check-phone`, { phone });
      return { exists: !!res.data.exists };
    } catch (e) {
      if (e.response?.status === 409) {
        return { exists: true, message: e.response?.data?.error || 'Phone number already existed' };
      }
      return { exists: false };
    }
  };

  const sendEmailOtp = async (email, phone = '') => {
    try {
      const res = await axios.post(`${API_URL}/send-email-otp`, { email, phone });
      return { success: true, message: res.data.message };
    } catch (e) {
      console.error(e);
      return { success: false, message: e.response?.data?.error || 'Failed to send verification OTP.' };
    }
  };

  const verifyEmailOtp = async (email, otp) => {
    try {
      const res = await axios.post(`${API_URL}/verify-email-otp`, { email, otp });
      return {
        success: true,
        message: res.data.message,
        emailVerificationToken: res.data.emailVerificationToken,
      };
    } catch (e) {
      console.error(e);
      return { success: false, message: e.response?.data?.error || 'Invalid or expired OTP.' };
    }
  };

  const login = async (identifier, password) => {
    try {
      const res = await axios.post(`${API_URL}/login`, { identifier, password });
      const token = res.data.token;
      let profile = null;
      try {
        const userRes = await axios.get(`${API_URL}/user`, {
          headers: { Authorization: `Bearer ${token}` },
          timeout: 8000,
        });
        profile = userRes.data;
        await AsyncStorage.setItem('userData', JSON.stringify(profile));
      } catch (profileErr) {
        console.log('Could not preload user profile on login:', profileErr?.message);
      }
      await AsyncStorage.setItem('userToken', token);
      setUserData(profile);
      setUserToken(token);
      return { success: true };
    } catch (e) {
      console.error(e);
      return { success: false, message: e.response?.data?.error || 'Network error: Cannot reach server.' };
    }
  };

  const register = async (identifier, email, emailVerificationToken, password, securityQuestion, securityAnswer) => {
    try {
      await axios.post(`${API_URL}/register`, {
        identifier,
        email,
        emailVerificationToken,
        password,
        securityQuestion,
        securityAnswer,
      });
      return { success: true };
    } catch (e) {
      console.error(e);
      return { success: false, message: e.response?.data?.error || 'Account creation failed.' };
    }
  };

  const logout = async () => {
    setUserToken(null);
    setUserData(null);
    await AsyncStorage.multiRemove(['userToken', 'userData']);
  };

  const isLoggedIn = async () => {
    try {
      setIsLoading(true);
      const token = await AsyncStorage.getItem('userToken');
      const cachedUserStr = await AsyncStorage.getItem('userData');
      let cachedUser = null;
      if (cachedUserStr) {
        try {
          cachedUser = JSON.parse(cachedUserStr);
        } catch {
          cachedUser = null;
        }
      }

      if (token) {
        try {
          const res = await axios.get(`${API_URL}/user`, {
            headers: { Authorization: `Bearer ${token}` },
            timeout: 8000,
          });
          if (res.data && res.data.id) {
            setUserToken(token);
            setUserData(res.data);
            await AsyncStorage.setItem('userData', JSON.stringify(res.data));
          } else {
            await logout();
          }
        } catch (err) {
          const status = err.response?.status;
          if (status === 401 || status === 403 || status === 404) {
            console.log('Stored citizen token invalid or user deleted, forcing login');
            await logout();
          } else if (cachedUser && cachedUser.id) {
            console.log('Network error on startup, keeping verified cached session alive');
            setUserToken(token);
            setUserData(cachedUser);
          } else {
            console.log('Unverified startup token without cached profile, requiring login');
            await logout();
          }
        }
      } else {
        setUserToken(null);
        setUserData(null);
      }
    } catch (e) {
      console.error(e);
      setUserToken(null);
      setUserData(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    isLoggedIn();
  }, []);

  return (
    <AuthContext.Provider
      value={{
        login,
        logout,
        register,
        checkPhoneExists,
        sendEmailOtp,
        verifyEmailOtp,
        getSecurityQuestion,
        verifySecurityAnswer,
        resetPassword,
        userToken,
        userData,
        isLoading,
        API_URL,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
