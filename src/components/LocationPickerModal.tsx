import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from '@/constants/theme';
import {
  fetchCities,
  fetchProvinces,
  type SelectedLocation,
} from '@/services/prayerService';

interface LocationPickerModalProps {
  visible: boolean;
  initialLocation: SelectedLocation;
  onClose: () => void;
  onSaved: (location: SelectedLocation) => void;
}

export function LocationPickerModal({
  visible,
  initialLocation,
  onClose,
  onSaved,
}: LocationPickerModalProps) {
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  const [provinces, setProvinces] = useState<string[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [selectedProvince, setSelectedProvince] = useState(initialLocation.provinsi);
  const [selectedCity, setSelectedCity] = useState(initialLocation.kabkota);
  const [provinceSearch, setProvinceSearch] = useState('');
  const [citySearch, setCitySearch] = useState('');
  const [loadingProvinces, setLoadingProvinces] = useState(false);
  const [loadingCities, setLoadingCities] = useState(false);
  const [provinceError, setProvinceError] = useState<string | null>(null);
  const [cityError, setCityError] = useState<string | null>(null);

  const loadProvinces = async () => {
    setLoadingProvinces(true);
    setProvinceError(null);
    try {
      const result = await fetchProvinces();
      setProvinces(result);
    } catch (error) {
      setProvinceError(
        error instanceof Error ? error.message : 'Provinsi gagal dimuat.',
      );
    } finally {
      setLoadingProvinces(false);
    }
  };

  const loadCities = async (province: string) => {
    setLoadingCities(true);
    setCityError(null);
    setCities([]);
    setSelectedCity('');
    try {
      const result = await fetchCities(province);
      setCities(result);
    } catch (error) {
      setCityError(
        error instanceof Error ? error.message : 'Kabupaten/kota gagal dimuat.',
      );
    } finally {
      setLoadingCities(false);
    }
  };

  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => {
      setSelectedProvince(initialLocation.provinsi);
      setSelectedCity(initialLocation.kabkota);
      setProvinceSearch('');
      setCitySearch('');
      void loadProvinces();
    }, 0);
    return () => clearTimeout(timer);
  }, [visible, initialLocation]);

  useEffect(() => {
    if (!visible || !selectedProvince) return;
    const timer = setTimeout(() => {
      void loadCities(selectedProvince);
    }, 0);
    return () => clearTimeout(timer);
  }, [selectedProvince, visible]);

  const filteredProvinces = useMemo(
    () =>
      provinces.filter((item) =>
        item.toLowerCase().includes(provinceSearch.toLowerCase()),
      ),
    [provinceSearch, provinces],
  );

  const filteredCities = useMemo(
    () =>
      cities.filter((item) =>
        item.toLowerCase().includes(citySearch.toLowerCase()),
      ),
    [cities, citySearch],
  );

  const save = () => {
    if (!selectedProvince || !selectedCity) return;
    onSaved({ provinsi: selectedProvince, kabkota: selectedCity });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}>
      <View style={[styles.backdrop, isTablet && styles.tabletBackdrop]}>
        <SafeAreaView
          style={[
            styles.modal,
            isTablet ? styles.tabletModal : styles.mobileModal,
          ]}>
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Pilih Lokasi</Text>
              <Text style={styles.subtitle}>Tentukan provinsi dan kota Anda</Text>
            </View>
            <Pressable
              onPress={onClose}
              style={styles.closeButton}
              accessibilityRole="button"
              accessibilityLabel="Tutup pemilih lokasi">
              <Ionicons name="close" size={24} color={COLORS.textPrimary} />
            </Pressable>
          </View>

          <View
            style={[
              styles.selectorColumns,
              isTablet && styles.tabletSelectorColumns,
            ]}>
            <View style={styles.selectorColumn}>
              <Text style={styles.fieldLabel}>Provinsi</Text>
              <TextInput
                value={provinceSearch}
                onChangeText={setProvinceSearch}
                placeholder="Cari provinsi"
                placeholderTextColor={COLORS.textSecondary}
                style={styles.searchInput}
                accessibilityLabel="Cari provinsi"
              />
              {loadingProvinces ? (
                <View style={styles.loadingState}>
                  <ActivityIndicator color={COLORS.primary} />
                  <Text style={styles.loadingText}>Memuat provinsi...</Text>
                </View>
              ) : provinceError ? (
                <RetryState message={provinceError} onRetry={loadProvinces} />
              ) : (
                <ScrollView
                  style={styles.optionList}
                  keyboardShouldPersistTaps="handled">
                  {filteredProvinces.map((province) => {
                    const active = province === selectedProvince;
                    return (
                      <Pressable
                        key={province}
                        onPress={() => setSelectedProvince(province)}
                        style={[styles.option, active && styles.activeOption]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}>
                        <Text
                          style={[
                            styles.optionText,
                            active && styles.activeOptionText,
                          ]}>
                          {province}
                        </Text>
                        {active ? (
                          <Ionicons
                            name="checkmark-circle"
                            size={20}
                            color={COLORS.primary}
                          />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}
            </View>

            <View style={styles.selectorColumn}>
              <Text style={styles.fieldLabel}>Kabupaten/Kota</Text>
              <TextInput
                value={citySearch}
                onChangeText={setCitySearch}
                placeholder="Cari kabupaten/kota"
                placeholderTextColor={COLORS.textSecondary}
                style={styles.searchInput}
                accessibilityLabel="Cari kabupaten atau kota"
              />
              {loadingCities ? (
                <View style={styles.loadingState}>
                  <ActivityIndicator color={COLORS.primary} />
                  <Text style={styles.loadingText}>Memuat kabupaten/kota...</Text>
                </View>
              ) : cityError ? (
                <RetryState
                  message={cityError}
                  onRetry={() => void loadCities(selectedProvince)}
                />
              ) : (
                <ScrollView
                  style={styles.optionList}
                  keyboardShouldPersistTaps="handled">
                  {filteredCities.map((city) => {
                    const active = city === selectedCity;
                    return (
                      <Pressable
                        key={city}
                        onPress={() => setSelectedCity(city)}
                        style={[styles.option, active && styles.activeOption]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}>
                        <Text
                          style={[
                            styles.optionText,
                            active && styles.activeOptionText,
                          ]}>
                          {city}
                        </Text>
                        {active ? (
                          <Ionicons
                            name="checkmark-circle"
                            size={20}
                            color={COLORS.primary}
                          />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}
            </View>
          </View>

          <Pressable
            onPress={save}
            disabled={!selectedProvince || !selectedCity}
            style={[
              styles.saveButton,
              (!selectedProvince || !selectedCity) && styles.disabledButton,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Simpan lokasi">
            <Text style={styles.saveButtonText}>Gunakan Lokasi</Text>
          </Pressable>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

function RetryState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={styles.errorState}>
      <Ionicons name="cloud-offline-outline" size={24} color={COLORS.textSecondary} />
      <Text style={styles.errorText}>{message}</Text>
      <Pressable
        onPress={onRetry}
        style={styles.retryButton}
        accessibilityRole="button"
        accessibilityLabel="Coba muat ulang">
        <Text style={styles.retryText}>Coba Lagi</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  tabletBackdrop: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  modal: {
    backgroundColor: COLORS.background,
  },
  mobileModal: {
    maxHeight: '88%',
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.md,
  },
  tabletModal: {
    width: '92%',
    maxWidth: 600,
    maxHeight: '82%',
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: TYPOGRAPHY.title,
    fontWeight: '800',
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: TYPOGRAPHY.body,
  },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  selectorColumns: {
    flexDirection: 'column',
    gap: SPACING.md,
  },
  tabletSelectorColumns: {
    flexDirection: 'row',
  },
  selectorColumn: {
    minHeight: 180,
    maxHeight: 280,
    flex: 1,
  },
  fieldLabel: {
    color: COLORS.textPrimary,
    fontSize: TYPOGRAPHY.body,
    fontWeight: '700',
    marginBottom: SPACING.sm,
  },
  searchInput: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    color: COLORS.textPrimary,
    paddingHorizontal: SPACING.md,
  },
  optionList: {
    marginTop: SPACING.sm,
  },
  option: {
    minHeight: 44,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.sm,
  },
  activeOption: {
    backgroundColor: COLORS.surface,
  },
  optionText: {
    color: COLORS.textSecondary,
    fontSize: TYPOGRAPHY.body,
  },
  activeOptionText: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  loadingState: {
    minHeight: 120,
    justifyContent: 'center',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  loadingText: {
    color: COLORS.textSecondary,
  },
  errorState: {
    minHeight: 120,
    justifyContent: 'center',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  errorText: {
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  retryButton: {
    minHeight: 44,
    justifyContent: 'center',
  },
  retryText: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  saveButton: {
    minHeight: 48,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: SPACING.md,
  },
  disabledButton: {
    opacity: 0.5,
  },
  saveButtonText: {
    color: COLORS.surface,
    fontSize: TYPOGRAPHY.subheading,
    fontWeight: '800',
  },
});
