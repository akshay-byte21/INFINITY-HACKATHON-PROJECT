import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  ScrollView,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const CATEGORY_TO_DEPT = {
  Electricity: 'Electricity Board / Power Distribution Department',
  'Street Light': 'Electricity Board / Power Distribution Department',
  Road: 'Municipal Corporation (Road Maintenance)',
  Water: 'Municipal Corporation (Water Supply Department)',
  Sanitary: 'Municipal Corporation (Sanitation Department)',
  Garbage: 'Municipal Corporation (Solid Waste Management)',
};

const ReviewComplaintScreen = ({ navigation, route }) => {
  const { imageUri, location, address, aiCategory, aiDescription, department } = route.params;

  const detectedCategory = aiCategory && CATEGORY_TO_DEPT[aiCategory] ? aiCategory : (aiCategory || 'Road');
  const lat = Number(location?.latitude || 0);
  const lng = Number(location?.longitude || 0);
  const accuracy = location?.accuracy ?? null;

  const handleNext = () => {
    const mappedDept =
      department || CATEGORY_TO_DEPT[detectedCategory] || 'Municipal Corporation (Road Maintenance)';

    navigation.navigate('Submit', {
      ...route.params,
      aiCategory: detectedCategory,
      department: mappedDept,
      location,
      address,
    });
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconButton}>
          <Ionicons name="arrow-back" size={24} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Review Issue</Text>
        <TouchableOpacity onPress={() => navigation.popToTop()} style={styles.iconButton}>
          <Ionicons name="close" size={24} color="#111827" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.imageContainer}>
          <Image source={{ uri: imageUri }} style={styles.image} resizeMode="cover" />
          <TouchableOpacity style={styles.editImageBtn} onPress={() => navigation.goBack()}>
            <Ionicons name="pencil" size={14} color="#1B8C4A" />
            <Text style={styles.editImageText}>Retake Photo</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionLabel}>Detected Category (AI)</Text>
        <View style={styles.badgeWrapper}>
          <View style={styles.categoryBadge}>
            <Text style={styles.categoryText}>{detectedCategory}</Text>
          </View>
        </View>

        <Text style={styles.sectionLabel}>AI Generated Description</Text>
        <Text style={styles.descriptionText}>{aiDescription}</Text>

        <Text style={styles.sectionLabel}>Location (Device GPS)</Text>
        <View style={styles.locationCard}>
          <View style={styles.locationContainer}>
            <View style={styles.locationIconBg}>
              <Ionicons name="location" size={20} color="#1B8C4A" />
            </View>
            <Text style={styles.locationText}>{address}</Text>
          </View>
          <View style={styles.coordsStrip}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
              <Ionicons name="pin" size={14} color="#059669" />
              <Text style={styles.coordsText}>
                {lat.toFixed(6)}, {lng.toFixed(6)}
              </Text>
            </View>
            <View style={styles.precisionPill}>
              <Text style={styles.precisionText}>
                {accuracy != null ? `±${Math.round(accuracy)}m GPS` : 'GPS Locked'}
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity style={styles.primaryButton} onPress={handleNext}>
          <Text style={styles.primaryButtonText}>Next</Text>
          <Ionicons name="arrow-forward" size={20} color="#fff" />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAFAFA',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    backgroundColor: '#FFFFFF',
  },
  iconButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#111827',
  },
  content: {
    padding: 20,
    paddingBottom: 32,
  },
  imageContainer: {
    width: '100%',
    height: 200,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#F3F4F6',
    marginBottom: 20,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  editImageBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: 'rgba(255,255,255,0.92)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  editImageText: {
    color: '#1B8C4A',
    fontWeight: '600',
    fontSize: 13,
    marginLeft: 4,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#6B7280',
    marginBottom: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  badgeWrapper: {
    flexDirection: 'row',
    marginBottom: 22,
  },
  categoryBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#D1FAE5',
  },
  categoryText: {
    color: '#1B8C4A',
    fontWeight: '700',
    fontSize: 14,
  },
  descriptionText: {
    fontSize: 15,
    color: '#111827',
    lineHeight: 22,
    marginBottom: 22,
  },
  locationCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  locationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
  },
  locationIconBg: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#ECFDF5',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  locationText: {
    fontSize: 14,
    color: '#374151',
    flex: 1,
    lineHeight: 20,
  },
  coordsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 9,
    backgroundColor: '#F8FAFC',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  coordsText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
  },
  precisionPill: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  precisionText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D',
  },
  footer: {
    padding: 16,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  primaryButton: {
    backgroundColor: '#1B8C4A',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    shadowColor: '#1B8C4A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    marginRight: 8,
  },
});

export default ReviewComplaintScreen;
