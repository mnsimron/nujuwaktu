import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LocationPickerModal } from '@/components/LocationPickerModal';
import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from '@/constants/theme';
import {
  clearCachedMonthlySchedule,
  getCachedMonthlyScheduleWindow,
  getSelectedLocation,
  getTodaySchedule,
  saveSelectedLocation,
  type SelectedLocation,
} from '@/services/prayerService';
import {
  DEFAULT_PRAYER_REMINDERS,
  getPrayerReminderPreferences,
  REMINDER_PREFERENCES_KEY,
  requestNotificationPermissions,
  sendTestNotification,
  syncPrayerNotifications,
  type PrayerReminderKey,
  type PrayerReminderPreferences,
} from '@/services/notificationService';

function permissionLabel(
  status: Location.PermissionStatus | null,
  servicesEnabled: boolean | null,
): string {
  if (servicesEnabled === false) return 'Layanan lokasi perangkat nonaktif';
  if (status === null) return 'Memeriksa izin GPS';
  if (status === Location.PermissionStatus.GRANTED) return 'Izin lokasi aktif';
  if (status === Location.PermissionStatus.DENIED) return 'Izin lokasi ditolak';
  return 'Izin lokasi belum diberikan';
}

export default function SettingsScreen() {
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  const [location, setLocation] = useState<SelectedLocation>({
    provinsi: 'Banten',
    kabkota: 'Kota Tangerang Selatan',
  });
  const [pickerVisible, setPickerVisible] = useState(false);
  const [reminders, setReminders] =
    useState<PrayerReminderPreferences>(DEFAULT_PRAYER_REMINDERS);
  const [permissionStatus, setPermissionStatus] =
    useState<Location.PermissionStatus | null>(null);
  const [locationServicesEnabled, setLocationServicesEnabled] =
    useState<boolean | null>(null);
  const [permissionBusy, setPermissionBusy] = useState(false);
  const [cacheBusy, setCacheBusy] = useState(false);
  const [notificationBusy, setNotificationBusy] = useState(false);

  useEffect(() => {
    let active = true;

    const loadPreferences = async () => {
      try {
        const [selectedLocation, storedReminders, permission, servicesEnabled] =
          await Promise.all([
            getSelectedLocation(),
            getPrayerReminderPreferences(),
            Location.getForegroundPermissionsAsync(),
            Location.hasServicesEnabledAsync(),
          ]);

        if (!active) return;
        setLocation(selectedLocation);
        setPermissionStatus(permission.status);
        setLocationServicesEnabled(servicesEnabled);
        setReminders(storedReminders);
      } catch (error) {
        if (!active) return;
        Alert.alert(
          'Pengaturan belum dapat dimuat',
          error instanceof Error
            ? error.message
            : 'Periksa kembali izin penyimpanan dan lokasi perangkat.',
        );
      }
    };

    void loadPreferences();
    return () => {
      active = false;
    };
  }, []);

  const saveLocation = async (selectedLocation: SelectedLocation) => {
    try {
      await saveSelectedLocation(selectedLocation);
      setLocation(selectedLocation);
      setPickerVisible(false);
    } catch (error) {
      Alert.alert(
        'Lokasi tidak tersimpan',
        error instanceof Error ? error.message : 'Silakan coba lagi.',
      );
      return;
    }

    try {
      await getTodaySchedule(selectedLocation, true);
    } catch (error) {
      Alert.alert(
        'Jadwal belum diperbarui',
        error instanceof Error ? error.message : 'Jadwal lokasi baru belum tersedia.',
      );
    }

    try {
      const [monthlySchedule, enabledPrayers] = await Promise.all([
        getCachedMonthlyScheduleWindow(selectedLocation),
        getPrayerReminderPreferences(),
      ]);
      await syncPrayerNotifications(
        monthlySchedule,
        enabledPrayers,
        selectedLocation.kabkota,
      );
    } catch (error) {
      Alert.alert(
        'Pengingat belum diperbarui',
        error instanceof Error
          ? error.message
          : 'Jadwal pengingat waktu sholat belum dapat diperbarui.',
      );
    }
  };

  const updateReminder = async (
    prayer: PrayerReminderKey,
    value: boolean,
  ) => {
    setNotificationBusy(true);
    try {
      const permissionGranted = await requestNotificationPermissions();
      if (!permissionGranted) {
        Alert.alert(
          'Izin notifikasi diperlukan',
          'Izinkan notifikasi agar pengingat waktu sholat dapat diterima.',
          [
            { text: 'Nanti', style: 'cancel' },
            { text: 'Buka Pengaturan', onPress: () => void openLocationSettings() },
          ],
        );
        return;
      }

      const next = { ...reminders, [prayer]: value };
      await AsyncStorage.setItem(
        REMINDER_PREFERENCES_KEY,
        JSON.stringify(next),
      );
      setReminders(next);

      try {
        const monthlySchedule = await getCachedMonthlyScheduleWindow(location);
        await syncPrayerNotifications(monthlySchedule, next, location.kabkota);
      } catch (error) {
        Alert.alert(
          'Pengingat belum diperbarui',
          error instanceof Error
            ? `Pengaturan tersimpan, tetapi jadwal pengingat belum diperbarui: ${error.message}`
            : 'Pengaturan tersimpan, tetapi jadwal pengingat belum diperbarui.',
        );
      }
    } catch (error) {
      Alert.alert(
        'Izin atau pengaturan pengingat gagal',
        error instanceof Error ? error.message : 'Silakan coba lagi.',
      );
    } finally {
      setNotificationBusy(false);
    }
  };

  const handleTestNotification = async () => {
    setNotificationBusy(true);
    try {
      const permissionGranted = await requestNotificationPermissions();
      if (!permissionGranted) {
        Alert.alert(
          'Izin notifikasi diperlukan',
          'Izinkan notifikasi agar pengingat waktu sholat dapat diterima.',
          [
            { text: 'Nanti', style: 'cancel' },
            { text: 'Buka Pengaturan', onPress: () => void openLocationSettings() },
          ],
        );
        return;
      }

      await sendTestNotification();
      Alert.alert(
        'Uji notifikasi dijadwalkan',
        'Notifikasi akan muncul dalam 3 detik.',
      );
    } catch (error) {
      Alert.alert(
        'Uji notifikasi gagal',
        error instanceof Error ? error.message : 'Silakan coba lagi.',
      );
    } finally {
      setNotificationBusy(false);
    }
  };

  const refreshCache = async () => {
    setCacheBusy(true);
    try {
      const now = new Date();
      await clearCachedMonthlySchedule(
        location,
        now.getMonth() + 1,
        now.getFullYear(),
      );
      await getTodaySchedule(location, true);
      let notificationSyncError: unknown = null;
      try {
        const [monthlySchedule, enabledPrayers] = await Promise.all([
          getCachedMonthlyScheduleWindow(location),
          getPrayerReminderPreferences(),
        ]);
        await syncPrayerNotifications(
          monthlySchedule,
          enabledPrayers,
          location.kabkota,
        );
      } catch (error) {
        notificationSyncError = error;
      }
      if (notificationSyncError) {
        Alert.alert(
          'Cache diperbarui, pengingat belum diperbarui',
          notificationSyncError instanceof Error
            ? notificationSyncError.message
            : 'Jadwal pengingat waktu sholat belum dapat diperbarui.',
        );
      } else {
        Alert.alert('Cache diperbarui', 'Jadwal bulan ini berhasil disinkronkan.');
      }
    } catch (error) {
      Alert.alert(
        'Pembaruan gagal',
        error instanceof Error
          ? error.message
          : 'Jadwal bulan ini belum dapat diperbarui.',
      );
    } finally {
      setCacheBusy(false);
    }
  };

  const refreshPermissionStatus = async () => {
    setPermissionBusy(true);
    try {
      const [permission, servicesEnabled] = await Promise.all([
        Location.getForegroundPermissionsAsync(),
        Location.hasServicesEnabledAsync(),
      ]);
      setPermissionStatus(permission.status);
      setLocationServicesEnabled(servicesEnabled);
    } catch (error) {
      Alert.alert(
        'Status lokasi tidak dapat diperbarui',
        error instanceof Error ? error.message : 'Silakan coba lagi.',
      );
    } finally {
      setPermissionBusy(false);
    }
  };

  const requestLocationPermission = async () => {
    setPermissionBusy(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      const servicesEnabled = await Location.hasServicesEnabledAsync();
      setPermissionStatus(permission.status);
      setLocationServicesEnabled(servicesEnabled);
    } catch (error) {
      Alert.alert(
        'Izin lokasi tidak dapat diminta',
        error instanceof Error ? error.message : 'Silakan coba lagi.',
      );
    } finally {
      setPermissionBusy(false);
    }
  };

  const openLocationSettings = async () => {
    try {
      await Linking.openSettings();
    } catch (error) {
      Alert.alert(
        'Pengaturan perangkat tidak dapat dibuka',
        error instanceof Error ? error.message : 'Buka pengaturan perangkat secara manual.',
      );
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          isTablet && styles.tabletScrollContent,
        ]}
        showsVerticalScrollIndicator={false}>
        <View style={[styles.content, isTablet && styles.tabletContent]}>
          <Text style={styles.pageTitle}>Pengaturan</Text>

          <View style={[styles.columns, isTablet && styles.tabletColumns]}>
            <View style={styles.column}>
              <SettingsCard title="Lokasi & Data Jadwal">
                <View style={styles.locationValue}>
                  <View style={styles.locationIcon}>
                    <Ionicons
                      name="location-outline"
                      size={22}
                      color={COLORS.primary}
                    />
                  </View>
                  <View style={styles.locationText}>
                    <Text style={styles.locationProvince}>
                      {location.provinsi}
                    </Text>
                    <Text style={styles.locationCity}>{location.kabkota}</Text>
                  </View>
                </View>
                <Pressable
                  onPress={() => setPickerVisible(true)}
                  style={styles.secondaryButton}
                  accessibilityRole="button"
                  accessibilityLabel="Pilih lokasi lain">
                  <Ionicons
                    name="map-outline"
                    size={20}
                    color={COLORS.primary}
                  />
                  <Text style={styles.secondaryButtonText}>Ubah Lokasi</Text>
                </Pressable>
                <Pressable
                  onPress={() => void refreshCache()}
                  disabled={cacheBusy}
                  style={[
                    styles.primaryButton,
                    cacheBusy && styles.disabledButton,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Perbarui cache jadwal">
                  <Ionicons
                    name="refresh-outline"
                    size={20}
                    color={COLORS.surface}
                  />
                  <Text style={styles.primaryButtonText}>
                    {cacheBusy ? 'Memperbarui...' : 'Perbarui Cache Jadwal'}
                  </Text>
                </Pressable>
              </SettingsCard>

              <SettingsCard title="Status Sensor & Izin">
                <View style={styles.statusRow}>
                  <View
                    style={[
                      styles.statusDot,
                      permissionStatus === Location.PermissionStatus.GRANTED &&
                        locationServicesEnabled !== false &&
                        styles.statusDotActive,
                    ]}
                  />
                  <Text style={styles.statusText}>
                    {permissionBusy
                      ? 'Memeriksa status GPS...'
                      : permissionLabel(permissionStatus, locationServicesEnabled)}
                  </Text>
                </View>
                {permissionStatus !== Location.PermissionStatus.GRANTED ? (
                  <Pressable
                    onPress={() => void requestLocationPermission()}
                    disabled={permissionBusy}
                    style={[
                      styles.secondaryButton,
                      permissionBusy && styles.disabledButton,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Minta izin lokasi">
                    <Ionicons
                      name="locate-outline"
                      size={20}
                      color={COLORS.primary}
                    />
                    <Text style={styles.secondaryButtonText}>
                      Minta Izin Lokasi
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => void openLocationSettings()}
                  style={styles.secondaryButton}
                  accessibilityRole="button"
                  accessibilityLabel="Buka pengaturan perangkat">
                  <Ionicons
                    name="settings-outline"
                    size={20}
                    color={COLORS.primary}
                  />
                  <Text style={styles.secondaryButtonText}>
                    Buka Pengaturan Perangkat
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => void refreshPermissionStatus()}
                  disabled={permissionBusy}
                  style={[
                    styles.secondaryButton,
                    permissionBusy && styles.disabledButton,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Perbarui status izin lokasi">
                  <Ionicons
                    name="refresh-outline"
                    size={20}
                    color={COLORS.primary}
                  />
                  <Text style={styles.secondaryButtonText}>
                    Perbarui Status Izin
                  </Text>
                </Pressable>
                <View style={styles.compassTip}>
                  <Ionicons
                    name="information-circle-outline"
                    size={20}
                    color={COLORS.primary}
                  />
                  <Text style={styles.compassTipText}>
                    Untuk kalibrasi kompas, gerakkan perangkat membentuk angka 8
                    jauh dari logam dan sumber elektromagnetik.
                  </Text>
                </View>
              </SettingsCard>
            </View>

            <View style={styles.column}>
              <SettingsCard title="Preferensi Pengingat Sholat">
                {[
                  ['subuh', 'Subuh'],
                  ['dzuhur', 'Dzuhur'],
                  ['ashar', 'Ashar'],
                  ['maghrib', 'Maghrib'],
                  ['isya', 'Isya'],
                ].map(([key, label]) => {
                  const prayer = key as PrayerReminderKey;
                  return (
                    <View key={prayer} style={styles.settingRow}>
                      <Text style={styles.settingLabel}>{label}</Text>
                      <Switch
                        value={reminders[prayer]}
                        onValueChange={(value) =>
                          void updateReminder(prayer, value)
                        }
                        disabled={notificationBusy}
                        trackColor={{
                          false: COLORS.border,
                          true: COLORS.primary,
                        }}
                        thumbColor={COLORS.surface}
                        accessibilityLabel={`Pengingat ${label}`}
                      />
                    </View>
                  );
                })}
                <Pressable
                  onPress={() => void handleTestNotification()}
                  disabled={notificationBusy}
                  style={[
                    styles.secondaryButton,
                    styles.testNotificationButton,
                    notificationBusy && styles.disabledButton,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Uji notifikasi dalam tiga detik">
                  <Ionicons
                    name="notifications-outline"
                    size={20}
                    color={COLORS.primary}
                  />
                  <Text style={styles.secondaryButtonText}>
                    Uji Notifikasi (3 Detik)
                  </Text>
                </Pressable>
              </SettingsCard>

              <SettingsCard title="Tentang NujuWaktu">
                <View style={styles.aboutRow}>
                  <View style={styles.appMark}>
                    <Ionicons name="time" size={28} color={COLORS.surface} />
                  </View>
                  <View style={styles.aboutText}>
                    <Text style={styles.appName}>NujuWaktu v1.0.0</Text>
                    <Text style={styles.tagline}>
                      Tepat Waktu, Tepat Arah.
                    </Text>
                  </View>
                </View>
                <Text style={styles.attribution}>
                  Sumber data: Bimas Islam Kementerian Agama RI via EQuran.id
                </Text>
              </SettingsCard>
            </View>
          </View>
        </View>
      </ScrollView>

      <LocationPickerModal
        visible={pickerVisible}
        initialLocation={location}
        onClose={() => setPickerVisible(false)}
        onSaved={(selectedLocation) => void saveLocation(selectedLocation)}
      />
    </SafeAreaView>
  );
}

function SettingsCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{title}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    flexGrow: 1,
  },
  tabletScrollContent: {
    alignItems: 'center',
  },
  content: {
    width: '100%',
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.xl,
  },
  tabletContent: {
    maxWidth: 768,
    alignSelf: 'center',
  },
  columns: {
    flexDirection: 'column',
  },
  tabletColumns: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
  },
  column: {
    flex: 1,
  },
  pageTitle: {
    color: COLORS.textPrimary,
    fontSize: TYPOGRAPHY.title,
    fontWeight: '800',
    marginVertical: SPACING.md,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  cardTitle: {
    color: COLORS.textPrimary,
    fontSize: TYPOGRAPHY.subheading,
    fontWeight: '800',
    marginBottom: SPACING.md,
  },
  locationValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  locationIcon: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  locationText: {
    flex: 1,
  },
  locationProvince: {
    color: COLORS.textSecondary,
    fontSize: TYPOGRAPHY.caption,
  },
  locationCity: {
    color: COLORS.textPrimary,
    fontSize: TYPOGRAPHY.subheading,
    fontWeight: '700',
  },
  primaryButton: {
    minHeight: 48,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  primaryButtonText: {
    color: COLORS.surface,
    fontWeight: '800',
  },
  secondaryButton: {
    minHeight: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  secondaryButtonText: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  disabledButton: {
    opacity: 0.6,
  },
  settingRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  testNotificationButton: {
    marginTop: SPACING.sm,
  },
  settingLabel: {
    color: COLORS.textPrimary,
    fontSize: TYPOGRAPHY.body,
    fontWeight: '600',
  },
  statusRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.textSecondary,
  },
  statusDotActive: {
    backgroundColor: COLORS.success,
  },
  statusText: {
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  compassTip: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  compassTipText: {
    flex: 1,
    color: COLORS.textSecondary,
    fontSize: TYPOGRAPHY.body,
  },
  aboutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  appMark: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  aboutText: {
    flex: 1,
  },
  appName: {
    color: COLORS.textPrimary,
    fontSize: TYPOGRAPHY.subheading,
    fontWeight: '800',
  },
  tagline: {
    color: COLORS.primary,
    fontSize: TYPOGRAPHY.body,
  },
  attribution: {
    color: COLORS.textSecondary,
    fontSize: TYPOGRAPHY.caption,
    marginTop: SPACING.md,
  },
});
