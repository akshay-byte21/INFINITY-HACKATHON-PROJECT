import React, { useContext, useEffect, useRef } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { AuthContext } from '../context/AuthContext';
import AuthStack from './AuthStack';
import AppStack from './AppStack';
import SplashScreen from '../screens/SplashScreen';
import { startCitizenNotificationEngine } from '../services/notificationService';

// AppNav: Handles auth-aware navigation and live real-time push notification engine
const AppNav = () => {
  const { isLoading, userToken, API_URL } = useContext(AuthContext);
  const navigationRef = useRef(null);

  useEffect(() => {
    if (!userToken || !API_URL) return;
    const stopEngine = startCitizenNotificationEngine(API_URL, userToken, navigationRef);
    return () => stopEngine?.();
  }, [userToken, API_URL]);

  if (isLoading) {
    return <SplashScreen />;
  }

  return (
    <NavigationContainer ref={navigationRef}>
      {userToken !== null ? <AppStack /> : <AuthStack />}
    </NavigationContainer>
  );
};

export default AppNav;
