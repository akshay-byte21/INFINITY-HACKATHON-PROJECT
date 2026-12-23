import React, { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, ActivityIndicator, Text, SafeAreaView, Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';

// Collects the sharpest available GPS reading (<= 8m target or lowest error within ~4.5s)
async function acquireBestGpsFix(onProgress) {
  let bestCoords = null;
  let sub = null;

  try {
    const initial = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Highest,
    });
    if (initial?.coords) {
      bestCoords = initial.coords;
      if (bestCoords.accuracy != null && bestCoords.accuracy <= 8) {
        return bestCoords;
      }
      if (onProgress) {
        onProgress(`Refining GPS pin (±${Math.round(bestCoords.accuracy || 20)}m)...`);
      }
    }
  } catch (e) {
    console.warn('Initial high-accuracy fix warning:', e?.message);
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (coords) => {
      if (settled) return;
      settled = true;
      if (sub) {
        try { sub.remove(); } catch {}
      }
      if (coords) resolve(coords);
      else reject(new Error('Unable to acquire GPS signal.'));
    };

    const timeout = setTimeout(() => {
      finish(bestCoords);
    }, 4200);

    Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.BestForNavigation,
        timeInterval: 400,
        distanceInterval: 0,
      },
      (update) => {
        if (!update?.coords) return;
        const c = update.coords;
        if (!bestCoords || (c.accuracy != null && (bestCoords.accuracy == null || c.accuracy < bestCoords.accuracy))) {
          bestCoords = c;
          if (onProgress && c.accuracy != null) {
            onProgress(`Locking exact GPS pin (±${Math.round(c.accuracy)}m)...`);
          }
        }
        if (c.accuracy != null && c.accuracy <= 8) {
          clearTimeout(timeout);
          finish(c);
        }
      }
    )
      .then((subscription) => {
        sub = subscription;
        if (settled) {
          try { sub.remove(); } catch {}
        }
      })
      .catch((watchErr) => {
        clearTimeout(timeout);
        if (bestCoords) finish(bestCoords);
        else reject(watchErr);
      });
  });
}

function formatGeocodeAddress(addr, coords) {
  if (!addr) {
    return `GPS Pin: ${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`;
  }
  const streetPart = [addr.streetNumber, addr.street || addr.name].filter(Boolean).join(' ');
  const areaPart = [addr.district || addr.subregion, addr.city].filter(Boolean).join(', ');
  const statePart = [addr.region, addr.postalCode, addr.country].filter(Boolean).join(', ');
  const lines = [
    [streetPart, areaPart].filter(Boolean).join(', '),
    statePart,
  ].filter(Boolean);

  return lines.length > 0
    ? lines.join('\n')
    : `GPS Pin: ${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`;
}

const CameraScreen = ({ navigation }) => {
  const [isLocating, setIsLocating] = useState(false);
  const [statusMessage, setStatusMessage] = useState('Opening Camera...');
  const hasMounted = useRef(false);

  useEffect(() => {
    if (!hasMounted.current) {
      hasMounted.current = true;
      takePictureAndLocate();
    }
  }, []);

  const takePictureAndLocate = async () => {
    try {
      const camPerm = await ImagePicker.requestCameraPermissionsAsync();
      const locPerm = await Location.requestForegroundPermissionsAsync();

      if (camPerm.status !== 'granted' || locPerm.status !== 'granted') {
        Alert.alert('Permissions Required', 'Camera and high-accuracy GPS permissions are required.');
        navigation.goBack();
        return;
      }

      const servicesEnabled = await Location.hasServicesEnabledAsync();
      if (!servicesEnabled) {
        Alert.alert(
          'Enable GPS Location',
          'Please turn ON Device Location (GPS) for pin-to-pin issue coordinates.'
        );
        navigation.goBack();
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.5,
      });

      if (result.canceled) {
        navigation.goBack();
        return;
      }

      const imageUri = result.assets[0].uri;

      setIsLocating(true);
      setStatusMessage('Locking pin-to-pin GPS coordinates...');

      const coords = await acquireBestGpsFix((msg) => setStatusMessage(msg));

      setStatusMessage('Resolving exact street address...');
      let finalAddress = `GPS Pin: ${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`;
      try {
        const reverseGeocode = await Location.reverseGeocodeAsync({
          latitude: coords.latitude,
          longitude: coords.longitude,
        });
        if (reverseGeocode.length > 0) {
          finalAddress = formatGeocodeAddress(reverseGeocode[0], coords);
        }
      } catch (geoErr) {
        console.warn('Reverse geocode fallback to raw coordinates:', geoErr?.message);
      }

      navigation.replace('AIProcessing', {
        imageUri,
        location: coords,
        address: finalAddress,
      });
    } catch (error) {
      console.error(error);
      Alert.alert('Location Error', 'Could not lock exact GPS coordinates. Please try again outdoors.');
      navigation.goBack();
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#1B8C4A" />
        {isLocating && <Text style={styles.loadingText}>{statusMessage}</Text>}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  loadingText: {
    color: '#fff',
    marginTop: 20,
    fontSize: 16,
    textAlign: 'center',
  },
});

export default CameraScreen;
