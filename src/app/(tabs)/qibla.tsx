import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { Magnetometer } from 'expo-sensors';
import { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from '@/constants/theme';
import {
  calculateQiblaBearing,
  getIndonesianCardinalDirection,
  normalizeDegrees,
} from '@/utils/qibla';

type LocationState =
  | { status: 'loading'; message: 'Meminta izin lokasi...' }
  | { status: 'denied'; message: 'Izin lokasi ditolak' }
  | { status: 'unavailable'; message: 'Lokasi perangkat tidak tersedia' }
  | { status: 'ready'; message: 'Lokasi berhasil ditemukan' };

function shortestAngleDifference(first: number, second: number): number {
  return Math.abs(((first - second + 540) % 360) - 180);
}

export default function QiblaScreen() {
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  const [locationState, setLocationState] = useState<LocationState>({
    status: 'loading',
    message: 'Meminta izin lokasi...',
  });
  const [qiblaBearing, setQiblaBearing] = useState<number | null>(null);
  const [heading, setHeading] = useState(0);
  const [sensorAvailable, setSensorAvailable] = useState(true);
  const filteredHeading = useRef<{ sine: number; cosine: number } | null>(null);
  const wasAligned = useRef(false);

  const requestLocation = async () => {
    setLocationState({ status: 'loading', message: 'Meminta izin lokasi...' });
    setQiblaBearing(null);

    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setLocationState({ status: 'denied', message: 'Izin lokasi ditolak' });
        return;
      }

      const servicesEnabled = await Location.hasServicesEnabledAsync();
      if (!servicesEnabled) {
        setLocationState({
          status: 'unavailable',
          message: 'Lokasi perangkat tidak tersedia',
        });
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const bearing = calculateQiblaBearing(
        position.coords.latitude,
        position.coords.longitude,
      );
      setQiblaBearing(bearing);
      setLocationState({ status: 'ready', message: 'Lokasi berhasil ditemukan' });
    } catch {
      setLocationState({
        status: 'unavailable',
        message: 'Lokasi perangkat tidak tersedia',
      });
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void requestLocation();
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    let subscription: ReturnType<typeof Magnetometer.addListener> | null = null;
    let active = true;

    Magnetometer.setUpdateInterval(100);
    Magnetometer.isAvailableAsync()
      .then((available) => {
        if (!active) return;
        setSensorAvailable(available);
        if (!available) return;

        subscription = Magnetometer.addListener(({ x, y }) => {
          const rawHeading = normalizeDegrees((Math.atan2(y, x) * 180) / Math.PI);
          const rawRadians = (rawHeading * Math.PI) / 180;
          const alpha = 0.18;

          if (!filteredHeading.current) {
            filteredHeading.current = {
              sine: Math.sin(rawRadians),
              cosine: Math.cos(rawRadians),
            };
          } else {
            filteredHeading.current = {
              sine:
                alpha * Math.sin(rawRadians) +
                (1 - alpha) * filteredHeading.current.sine,
              cosine:
                alpha * Math.cos(rawRadians) +
                (1 - alpha) * filteredHeading.current.cosine,
            };
          }

          const filteredRadians = Math.atan2(
            filteredHeading.current.sine,
            filteredHeading.current.cosine,
          );
          setHeading(normalizeDegrees((filteredRadians * 180) / Math.PI));
        });
      })
      .catch(() => {
        if (active) setSensorAvailable(false);
      });

    return () => {
      active = false;
      subscription?.remove();
      filteredHeading.current = null;
    };
  }, []);

  const alignmentDifference =
    qiblaBearing === null ? null : shortestAngleDifference(heading, qiblaBearing);
  const aligned = alignmentDifference !== null && alignmentDifference <= 3;

  useEffect(() => {
    if (aligned && !wasAligned.current) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    wasAligned.current = aligned;
  }, [aligned]);

  const pointerRotation =
    qiblaBearing === null ? 0 : normalizeDegrees(qiblaBearing - heading);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          isTablet && styles.tabletScrollContent,
        ]}>
        <View style={[styles.content, isTablet && styles.tabletContent]}>
          <Text style={styles.title}>Kompas Kiblat</Text>

          {locationState.status !== 'ready' ? (
            <LocationStateCard
              locationState={locationState}
              onRetry={locationState.status === 'denied' ? requestLocation : undefined}
            />
          ) : null}

          {!sensorAvailable ? (
            <View style={styles.warningCard}>
              <Ionicons
                name="warning-outline"
                size={20}
                color={COLORS.textPrimary}
              />
              <Text style={styles.warningText}>
                Sensor magnetometer tidak tersedia pada perangkat ini.
              </Text>
            </View>
          ) : null}

          <View style={isTablet ? styles.tabletCompassLayout : undefined}>
            <View style={styles.compassWrapper}>
              <View style={styles.compassDial}>
                <Text style={[styles.cardinal, styles.north]}>U</Text>
                <Text style={[styles.cardinal, styles.east]}>T</Text>
                <Text style={[styles.cardinal, styles.south]}>S</Text>
                <Text style={[styles.cardinal, styles.west]}>B</Text>

                <View style={styles.dialCenter}>
                  <Text style={styles.headingDegree}>{heading.toFixed(0)}°</Text>
                  {qiblaBearing !== null ? (
                    <Text style={styles.qiblaDirection}>
                      {getIndonesianCardinalDirection(qiblaBearing)}
                    </Text>
                  ) : (
                    <Text style={styles.qiblaDirection}>Menunggu lokasi</Text>
                  )}
                </View>

                {qiblaBearing !== null && sensorAvailable ? (
                  <View
                    style={[
                      styles.pointerContainer,
                      { transform: [{ rotate: `${pointerRotation}deg` }] },
                    ]}>
                    <Ionicons
                      name="navigate"
                      size={72}
                      color={aligned ? COLORS.secondary : COLORS.primary}
                    />
                  </View>
                ) : null}
              </View>
            </View>

            <View style={styles.readoutColumn}>
              <View
                style={[
                  styles.statusCard,
                  aligned && styles.alignedStatusCard,
                ]}>
                <Ionicons
                  name={aligned ? 'checkmark-circle' : 'compass-outline'}
                  size={24}
                  color={COLORS.textPrimary}
                />
                <Text style={styles.statusText}>
                  {aligned
                    ? 'Arah Kiblat Tepat'
                    : qiblaBearing === null
                      ? 'Menentukan arah Kiblat'
                      : 'Putar perangkat perlahan'}
                </Text>
              </View>

              <View style={styles.readoutCard}>
                <View style={styles.readoutItem}>
                  <Text style={styles.readoutLabel}>Arah perangkat</Text>
                  <Text style={styles.readoutValue}>{heading.toFixed(1)}°</Text>
                </View>
                <View style={styles.readoutDivider} />
                <View style={styles.readoutItem}>
                  <Text style={styles.readoutLabel}>Arah Kiblat</Text>
                  <Text style={styles.readoutValue}>
                    {qiblaBearing === null ? '--°' : `${qiblaBearing.toFixed(1)}°`}
                  </Text>
                </View>
              </View>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function LocationStateCard({
  locationState,
  onRetry,
}: {
  locationState: LocationState;
  onRetry?: () => void;
}) {
  const isLoading = locationState.status === 'loading';

  return (
    <View style={styles.locationCard}>
      <Ionicons
        name={isLoading ? 'location-outline' : 'location-outline'}
        size={22}
        color={COLORS.primary}
      />
      <Text style={styles.locationText}>{locationState.message}</Text>
      {onRetry ? (
        <Pressable
          onPress={onRetry}
          style={styles.retryButton}
          accessibilityRole="button"
          accessibilityLabel="Minta izin lokasi lagi">
          <Text style={styles.retryText}>Coba Lagi</Text>
        </Pressable>
      ) : null}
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
    maxWidth: 1024,
    alignSelf: 'center',
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: TYPOGRAPHY.title,
    fontWeight: '800',
    marginBottom: SPACING.md,
  },
  locationCard: {
    minHeight: 56,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    marginBottom: SPACING.md,
  },
  locationText: {
    flex: 1,
    color: COLORS.textSecondary,
    fontSize: TYPOGRAPHY.body,
  },
  retryButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
  },
  retryText: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  warningCard: {
    minHeight: 56,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.secondary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    marginBottom: SPACING.md,
  },
  warningText: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: TYPOGRAPHY.body,
  },
  tabletCompassLayout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xl,
  },
  compassWrapper: {
    alignItems: 'center',
  },
  compassDial: {
    width: 300,
    height: 300,
    borderRadius: 150,
    borderWidth: 2,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardinal: {
    position: 'absolute',
    color: COLORS.textSecondary,
    fontSize: TYPOGRAPHY.subheading,
    fontWeight: '800',
  },
  north: { top: 14 },
  east: { right: 18 },
  south: { bottom: 14 },
  west: { left: 18 },
  dialCenter: {
    alignItems: 'center',
  },
  headingDegree: {
    color: COLORS.textPrimary,
    fontSize: TYPOGRAPHY.heading,
    fontWeight: '800',
  },
  qiblaDirection: {
    color: COLORS.textSecondary,
    fontSize: TYPOGRAPHY.caption,
  },
  pointerContainer: {
    position: 'absolute',
    width: 300,
    height: 300,
    justifyContent: 'flex-start',
    alignItems: 'center',
  },
  statusCard: {
    minHeight: 56,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  alignedStatusCard: {
    backgroundColor: COLORS.secondary,
    borderColor: COLORS.secondary,
  },
  statusText: {
    color: COLORS.textPrimary,
    fontSize: TYPOGRAPHY.subheading,
    fontWeight: '800',
  },
  readoutColumn: {
    marginTop: SPACING.lg,
  },
  readoutCard: {
    minHeight: 88,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    flexDirection: 'row',
    alignItems: 'center',
  },
  readoutItem: {
    flex: 1,
    alignItems: 'center',
  },
  readoutDivider: {
    width: 1,
    height: 48,
    backgroundColor: COLORS.border,
  },
  readoutLabel: {
    color: COLORS.textSecondary,
    fontSize: TYPOGRAPHY.caption,
  },
  readoutValue: {
    color: COLORS.textPrimary,
    fontSize: TYPOGRAPHY.heading,
    fontWeight: '800',
  },
});
