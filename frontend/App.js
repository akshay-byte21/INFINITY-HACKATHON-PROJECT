import React from 'react';
import { AuthProvider } from './src/context/AuthContext';
import AppNav from './src/navigation/AppNav';
import OfflineOverlay from './src/components/OfflineOverlay';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

export default function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }} edges={['top', 'left', 'right']}>
        <StatusBar style="dark" backgroundColor="#FFFFFF" translucent={false} />
        <AuthProvider>
          <AppNav />
          <OfflineOverlay />
        </AuthProvider>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
