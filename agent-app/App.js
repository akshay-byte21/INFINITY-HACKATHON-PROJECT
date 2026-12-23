import React, { useContext, useEffect, useRef } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator, CardStyleInterpolators } from '@react-navigation/stack';
import { AuthProvider, AuthContext } from './src/context/AuthContext';
import LoginScreen from './src/screens/LoginScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import ResolutionScreen from './src/screens/ResolutionScreen';
import SplashScreen from './src/screens/SplashScreen';
import OfflineOverlay from './src/components/OfflineOverlay';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { startAgentNotificationEngine } from './src/services/notificationService';

const Stack = createStackNavigator();

const AppNavigator = ({ navigationRef }) => {
  const { userToken, isLoading, API_URL } = useContext(AuthContext);

  useEffect(() => {
    if (!userToken || !API_URL) return;
    const stopEngine = startAgentNotificationEngine(API_URL, userToken, navigationRef);
    return () => stopEngine?.();
  }, [userToken, API_URL, navigationRef]);

  if (isLoading) {
    return <SplashScreen />;
  }

  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        cardStyleInterpolator: CardStyleInterpolators.forHorizontalIOS,
        transitionSpec: {
          open: { animation: 'timing', config: { duration: 300 } },
          close: { animation: 'timing', config: { duration: 300 } },
        },
      }}
    >
      {userToken == null ? (
        <>
          <Stack.Screen
            name="Splash"
            component={SplashScreen}
            options={{ cardStyleInterpolator: CardStyleInterpolators.forFadeFromBottomAndroid }}
          />
          <Stack.Screen name="Login" component={LoginScreen} />
        </>
      ) : (
        <>
          <Stack.Screen name="Dashboard" component={DashboardScreen} />
          <Stack.Screen
            name="Resolution"
            component={ResolutionScreen}
            options={{
              headerShown: false,
              cardStyleInterpolator: CardStyleInterpolators.forModalPresentationIOS,
            }}
          />
        </>
      )}
    </Stack.Navigator>
  );
};

export default function App() {
  const navigationRef = useRef(null);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }} edges={['top', 'left', 'right']}>
        <StatusBar style="dark" backgroundColor="#FFFFFF" translucent={false} />
        <AuthProvider>
          <NavigationContainer ref={navigationRef}>
            <AppNavigator navigationRef={navigationRef} />
          </NavigationContainer>
          <OfflineOverlay />
        </AuthProvider>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
