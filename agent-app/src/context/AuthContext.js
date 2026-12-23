import React, { createContext, useState, useEffect } from 'react';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [userToken, setUserToken] = useState(null);
  const [agent, setAgent] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // Use the active Vercel production URL
  const API_URL = 'https://ap-municipal-admin.vercel.app';

  // login: to handle client requests for login and it processes the request to interact with database/AI and returns a response
  const login = async (phone) => {
    try {
      const res = await axios.post(`${API_URL}/agent-login`, { phone });
      const { token, staff } = res.data;
      setUserToken(token);
      setAgent(staff);
      await AsyncStorage.setItem('userToken', token);
      await AsyncStorage.setItem('agentData', JSON.stringify(staff));
      return { success: true };
    } catch (e) {
      console.error(e);
      return { success: false, message: e.response?.data?.error || 'Network error' };
    }
  };

  // logout: to handle client requests for logout and it processes the request to interact with database/AI and returns a response
  const logout = async () => {
    setUserToken(null);
    setAgent(null);
    await AsyncStorage.removeItem('userToken');
    await AsyncStorage.removeItem('agentData');
  };

  // loadAuthData: verifies persisted agent session while blocking stale/deleted tokens
  const loadAuthData = async () => {
    try {
      const token = await AsyncStorage.getItem('userToken');
      const staffStr = await AsyncStorage.getItem('agentData');
      let parsedStaff = null;
      if (staffStr) {
        try {
          parsedStaff = JSON.parse(staffStr);
        } catch {
          parsedStaff = null;
        }
      }

      if (token && parsedStaff && parsedStaff.id) {
        try {
          const res = await axios.get(`${API_URL}/agent/me`, {
            headers: { Authorization: `Bearer ${token}` },
            timeout: 8000
          });
          const liveStaff = res.data?.staff || parsedStaff;
          setUserToken(token);
          setAgent(liveStaff);
          await AsyncStorage.setItem('agentData', JSON.stringify(liveStaff));
        } catch (err) {
          const status = err.response?.status;
          if (status === 401 || status === 403 || status === 404) {
            console.log('Agent token expired/invalid or agent removed, forcing login');
            await logout();
          } else {
            console.log('Network error on startup, keeping verified cached agent session alive');
            setUserToken(token);
            setAgent(parsedStaff);
          }
        }
      } else {
        await logout();
      }
    } catch (e) {
      console.error(e);
      setUserToken(null);
      setAgent(null);
    }
    setIsLoading(false);
  };

  useEffect(() => {
    loadAuthData();
  }, []);

  return (
    <AuthContext.Provider value={{ login, logout, userToken, agent, isLoading, API_URL }}>
      {children}
    </AuthContext.Provider>
  );
};
