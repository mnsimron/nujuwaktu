import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  ImageBackground,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from '@/constants/theme';
import { LocationPickerModal } from '@/components/LocationPickerModal';
import {
  DailySchedule,
  getCachedMonthlyScheduleWindow,
  getSelectedLocation,
  getTodaySchedule,
  PrayerTimeItem,
  saveSelectedLocation,
  type SelectedLocation,
} from '@/services/prayerService';
import {
  getPrayerReminderPreferences,
  syncPrayerNotifications,
} from '@/services/notificationService';
import {
  evaluatePrayerSchedule,
  getUpcomingPrayerTimestamp,
  type BasePrayerTime,
} from '@/utils/prayerTimeHelper';

function formatCountdown(targetTime: number, now: Date): string {
  const difference = Math.max(0, targetTime - now.getTime());
  const totalSeconds = Math.floor(difference / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds]
    .map((value) => value.toString().padStart(2, '0'))
    .join(':');
}

function formatLocalClock(now: Date | null): string {
  if (!now) return '--:--:-- WIB';
  return `${new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(now)} WIB`;
}

function openProviderWebsite(): void {
  void Linking.openURL('https://equran.id').catch((error: unknown) => {
    Alert.alert(
      'Situs tidak dapat dibuka',
      error instanceof Error ? error.message : 'Silakan coba lagi nanti.',
    );
  });
}

async function syncNotificationsForLocation(
  selectedLocation: SelectedLocation,
): Promise<void> {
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
  } catch (syncError) {
    Alert.alert(
      'Pengingat belum diperbarui',
      syncError instanceof Error
        ? syncError.message
        : 'Jadwal pengingat waktu sholat belum dapat diperbarui.',
    );
  }
}

export default function PrayerScheduleScreen() {
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  const [schedule, setSchedule] = useState<DailySchedule | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const [location, setLocation] = useState<SelectedLocation>({
    provinsi: 'Banten',
    kabkota: 'Kota Tangerang Selatan',
  });
  const [pickerVisible, setPickerVisible] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let active = true;
    const loadInitialSchedule = async () => {
      let selectedLocation: SelectedLocation | null = null;
      try {
        selectedLocation = await getSelectedLocation();
        if (!active) return;
        setLocation(selectedLocation);
        const result = await getTodaySchedule(selectedLocation);
        if (!active) return;

        const currentDate = new Date();
        setNow(currentDate);
        setSchedule({
          ...result,
          times: evaluatePrayerSchedule(
            result.times.map(({ id, name, time }: PrayerTimeItem) => ({
              id,
              name,
              time,
            })),
            currentDate,
          ),
        });
        setError(null);
      } catch {
        if (active) {
          setError('Jadwal shalat belum dapat dimuat. Silakan coba lagi.');
        }
      } finally {
        if (active) {
          setLoading(false);
          if (selectedLocation) {
            void syncNotificationsForLocation(selectedLocation);
          }
        }
      }
    };

    void loadInitialSchedule();

    return () => {
      active = false;
    };
  }, []);

  const loadSchedule = async (
    selectedLocation: SelectedLocation,
    forceRefresh = false,
  ) => {
    setError(null);
    try {
      const result = await getTodaySchedule(selectedLocation, forceRefresh);
      const currentDate = new Date();
      setNow(currentDate);
      setSchedule({
        ...result,
        times: evaluatePrayerSchedule(
          result.times.map(({ id, name, time }: PrayerTimeItem) => ({
            id,
            name,
            time,
          })),
          currentDate,
        ),
      });
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Jadwal shalat belum dapat dimuat.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
      void syncNotificationsForLocation(selectedLocation);
    }
  };

  const onLocationSaved = async (selectedLocation: SelectedLocation) => {
    setPickerVisible(false);
    setLoading(true);
    try {
      await saveSelectedLocation(selectedLocation);
      setLocation(selectedLocation);
      await loadSchedule(selectedLocation, true);
    } catch (saveError) {
      setLoading(false);
      Alert.alert(
        'Lokasi tidak tersimpan',
        saveError instanceof Error ? saveError.message : 'Silakan coba lagi.',
      );
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    void loadSchedule(location, true);
  };

  useEffect(() => {
    const timer = setInterval(() => {
      const currentDate = new Date();
      setNow(currentDate);
      setSchedule((currentSchedule) => {
        if (!currentSchedule) return currentSchedule;
        const baseTimes: BasePrayerTime[] = currentSchedule.times.map(
          ({ id, name, time }: PrayerTimeItem) => ({ id, name, time }),
        );
        return {
          ...currentSchedule,
          times: evaluatePrayerSchedule(baseTimes, currentDate),
        };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const upcoming = useMemo(
    () => schedule?.times.find((item) => item.isNext) ?? null,
    [schedule],
  );
  const countdownTarget =
    schedule && now ? getUpcomingPrayerTimestamp(schedule.times, now) : null;

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerState}>
          <Text style={styles.stateText}>Memuat jadwal shalat...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error || !schedule) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerState}>
          <Ionicons name="cloud-offline-outline" size={32} color={COLORS.textSecondary} />
          <Text style={styles.stateText}>{error ?? 'Jadwal shalat tidak tersedia.'}</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          isTablet && styles.tabletScrollContent,
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
        showsVerticalScrollIndicator={false}>
        <View style={[styles.content, isTablet && styles.tabletContent]}>
          <View style={styles.header}>
            <Pressable
              onPress={() => setPickerVisible(true)}
              style={styles.locationRow}
              accessibilityRole="button"
              accessibilityLabel={`Pilih lokasi, saat ini ${schedule.city}`}>
              <Ionicons name="location-outline" size={20} color={COLORS.primary} />
              <Text style={styles.cityName}>{schedule.city}</Text>
              <Ionicons
                name="chevron-down"
                size={18}
                color={COLORS.textSecondary}
              />
            </Pressable>
            <Text style={styles.dateText}>{schedule.gregorianDate}</Text>
            <Text style={styles.hijriText}>{schedule.hijriDate}</Text>
            <Text style={styles.clockText}>{formatLocalClock(now)}</Text>
          </View>

          {isTablet ? (
            <View style={styles.tabletColumns}>
              <View style={styles.leftColumn}>
                <HeroCard
                  upcoming={upcoming}
                  countdown={
                    countdownTarget && now
                      ? formatCountdown(countdownTarget, now)
                      : '--:--:--'
                  }
                />
                <LocationSummary schedule={schedule} />
              </View>
              <View style={styles.rightColumn}>
                <PrayerList times={schedule.times} />
              </View>
            </View>
          ) : (
            <>
              <HeroCard
                upcoming={upcoming}
                countdown={
                  countdownTarget && now
                    ? formatCountdown(countdownTarget, now)
                    : '--:--:--'
                }
              />
              <Text style={styles.sectionTitle}>Waktu Shalat Hari Ini</Text>
              <PrayerList times={schedule.times} />
            </>
          )}
        </View>
        <View
          style={[
            styles.attributionFooter,
            isTablet && styles.tabletAttributionFooter,
          ]}>
          <Text style={styles.attributionText}>
            Jadwal sholat resmi Bimas Islam Kemenag RI • Powered by{' '}
          </Text>
          <Pressable
            onPress={openProviderWebsite}
            style={styles.attributionLinkButton}
            accessibilityRole="link"
            accessibilityLabel="Kunjungi situs eQuran.id"
            accessibilityHint="Membuka situs eQuran.id di browser.">
            <Text style={styles.attributionLinkText}>eQuran.id</Text>
          </Pressable>
        </View>
      </ScrollView>
      <LocationPickerModal
        visible={pickerVisible}
        initialLocation={location}
        onClose={() => setPickerVisible(false)}
        onSaved={onLocationSaved}
      />
    </SafeAreaView>
  );
}

function HeroCard({
  upcoming,
  countdown,
}: {
  upcoming: PrayerTimeItem | null;
  countdown: string;
}) {
  return (
    <ImageBackground
      source={require('../../../assets/images/shalat-card.jpeg')}
      resizeMode="cover"
      imageStyle={styles.heroImage}
      style={styles.heroCard}>
      <LinearGradient
        colors={['rgba(0, 82, 212, 0.45)', 'rgba(0, 57, 148, 0.05)']}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={styles.heroOverlay}
      />
      <View>
        <Text style={styles.heroLabel}>Shalat Berikutnya</Text>
        <Text style={styles.heroPrayerName}>{upcoming?.name ?? 'Subuh'}</Text>
        <Text style={styles.heroTime}>{upcoming?.time ?? '--:--'}</Text>
      </View>
      <View style={styles.countdownBadge}>
        <Ionicons name="time-outline" size={16} color={COLORS.textPrimary} />
        <Text style={styles.countdownText}>{countdown}</Text>
      </View>
    </ImageBackground>
  );
}

function LocationSummary({ schedule }: { schedule: DailySchedule }) {
  return (
    <View style={styles.locationSummary}>
      <Ionicons name="navigate-outline" size={22} color={COLORS.primary} />
      <View style={styles.locationSummaryText}>
        <Text style={styles.locationSummaryTitle}>Lokasi Aktif</Text>
        <Text style={styles.locationSummaryValue}>
          {schedule.city}, {schedule.province}
        </Text>
      </View>
    </View>
  );
}

function PrayerList({ times }: { times: PrayerTimeItem[] }) {
  return (
    <View style={styles.prayerList}>
      {times.map((item) => (
        <View
          key={item.id}
          style={[
            styles.prayerCard,
            item.isNext && styles.nextPrayerCard,
            item.isPassed && styles.passedPrayerCard,
          ]}>
          <View style={styles.prayerNameRow}>
            {item.isNext ? (
              <View style={styles.nextDot} />
            ) : (
              <Ionicons
                name={item.isPassed ? 'checkmark-circle-outline' : 'ellipse-outline'}
                size={18}
                color={item.isPassed ? COLORS.textSecondary : COLORS.primary}
              />
            )}
            <Text style={[styles.prayerName, item.isPassed && styles.passedText]}>
              {item.name}
            </Text>
          </View>
          <Text style={[styles.prayerTime, item.isNext && styles.nextPrayerTime]}>
            {item.time}
          </Text>
        </View>
      ))}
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
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xl,
  },
  tabletContent: {
    width: '100%',
    maxWidth: 1024,
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
  },
  header: {
    marginBottom: SPACING.md,
  },
  locationRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  cityName: {
    color: COLORS.textPrimary,
    fontSize: TYPOGRAPHY.subheading,
    fontWeight: '700',
  },
  dateText: {
    marginTop: SPACING.xs,
    color: COLORS.textSecondary,
    fontSize: TYPOGRAPHY.body,
  },
  hijriText: {
    color: COLORS.textSecondary,
    fontSize: TYPOGRAPHY.caption,
    marginTop: 2,
  },
  clockText: {
    color: COLORS.primary,
    fontSize: TYPOGRAPHY.subheading,
    fontWeight: '800',
    marginTop: SPACING.sm,
  },
  heroCard: {
    minHeight: 180,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: COLORS.primary,
    padding: SPACING.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  heroImage: {
    borderRadius: 20,
  },
  heroOverlay: {
    ...StyleSheet.absoluteFill,
  },
  heroLabel: {
    color: COLORS.surface,
    fontSize: TYPOGRAPHY.body,
    opacity: 0.85,
  },
  heroPrayerName: {
    color: COLORS.surface,
    fontSize: TYPOGRAPHY.heading,
    fontWeight: '800',
    marginTop: SPACING.sm,
  },
  heroTime: {
    color: COLORS.surface,
    fontSize: TYPOGRAPHY.heroTime,
    fontWeight: '800',
  },
  countdownBadge: {
    minHeight: 44,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.secondary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.md,
  },
  countdownText: {
    color: COLORS.textPrimary,
    fontSize: TYPOGRAPHY.subheading,
    fontWeight: '800',
  },
  sectionTitle: {
    marginTop: SPACING.lg,
    marginBottom: SPACING.sm,
    color: COLORS.textPrimary,
    fontSize: TYPOGRAPHY.subheading,
    fontWeight: '700',
  },
  prayerList: {
    gap: SPACING.sm,
  },
  prayerCard: {
    minHeight: 68,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
  },
  nextPrayerCard: {
    borderColor: COLORS.primary,
    borderWidth: 2,
  },
  passedPrayerCard: {
    opacity: 0.58,
  },
  prayerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  nextDot: {
    width: 10,
    height: 10,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.secondary,
  },
  prayerName: {
    color: COLORS.textPrimary,
    fontSize: TYPOGRAPHY.subheading,
    fontWeight: '700',
  },
  passedText: {
    color: COLORS.textSecondary,
  },
  prayerTime: {
    color: COLORS.textPrimary,
    fontSize: TYPOGRAPHY.heading,
    fontWeight: '800',
  },
  nextPrayerTime: {
    color: COLORS.primary,
  },
  tabletColumns: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.lg,
  },
  leftColumn: {
    width: '45%',
    gap: SPACING.md,
  },
  rightColumn: {
    width: '55%',
  },
  attributionFooter: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.xl,
    paddingBottom: SPACING.xxl + SPACING.md,
  },
  tabletAttributionFooter: {
    maxWidth: 1024,
    alignSelf: 'center',
  },
  attributionText: {
    flexShrink: 1,
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '300',
    textAlign: 'center',
    lineHeight: 16,
  },
  attributionLinkButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: SPACING.xs,
  },
  attributionLinkText: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 16,
  },
  locationSummary: {
    minHeight: 72,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.md,
  },
  locationSummaryText: {
    flex: 1,
  },
  locationSummaryTitle: {
    color: COLORS.textSecondary,
    fontSize: TYPOGRAPHY.caption,
  },
  locationSummaryValue: {
    color: COLORS.textPrimary,
    fontSize: TYPOGRAPHY.body,
    fontWeight: '700',
  },
  centerState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.lg,
  },
  stateText: {
    color: COLORS.textSecondary,
    fontSize: TYPOGRAPHY.body,
    textAlign: 'center',
  },
});
