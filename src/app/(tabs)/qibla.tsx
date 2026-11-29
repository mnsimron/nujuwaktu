import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { useFocusEffect } from 'expo-router';
import { Magnetometer } from 'expo-sensors';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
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

type SensorStatus = 'waiting' | 'active' | 'unavailable';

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
  const [sensorStatus, setSensorStatus] = useState<SensorStatus>('waiting');
  const [sensorSource, setSensorSource] = useState<'native' | 'magnetometer'>(
    'native',
  );
  const [calibrationAttempt, setCalibrationAttempt] = useState(0);
  const [animatedHeading] = useState(() => new Animated.Value(0));
  const continuousHeading = useRef(0);
  const lastHeadingUiUpdate = useRef(0);
  const filteredHeading = useRef<{ sine: number; cosine: number } | null>(null);
  const wasAligned = useRef(false);

  const restartCompass = useCallback(() => {
    animatedHeading.stopAnimation();
    animatedHeading.setValue(0);
    continuousHeading.current = 0;
    lastHeadingUiUpdate.current = 0;
    setLocationState({ status: 'loading', message: 'Meminta izin lokasi...' });
    setQiblaBearing(null);
    setHeading(0);
    setSensorStatus('waiting');
    setSensorSource('native');
    filteredHeading.current = null;
    setCalibrationAttempt((attempt) => attempt + 1);
  }, [animatedHeading]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      let usedFallback = false;
      let receivedHeading = false;
      let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
      let headingSubscription: Location.LocationSubscription | null = null;
      let magnetometerSubscription:
        | ReturnType<typeof Magnetometer.addListener>
        | null = null;

      const updateHeading = (rawHeading: number) => {
        if (!active || !Number.isFinite(rawHeading)) return;

        const normalizedHeading = normalizeDegrees(rawHeading);
        const radians = (normalizedHeading * Math.PI) / 180;
        const alpha = 0.2;
        const current = filteredHeading.current;
        filteredHeading.current = current
          ? {
              sine:
                alpha * Math.sin(radians) + (1 - alpha) * current.sine,
              cosine:
                alpha * Math.cos(radians) + (1 - alpha) * current.cosine,
            }
          : { sine: Math.sin(radians), cosine: Math.cos(radians) };

        const filteredRadians = Math.atan2(
          filteredHeading.current.sine,
          filteredHeading.current.cosine,
        );
        const smoothedHeading = normalizeDegrees(
          (filteredRadians * 180) / Math.PI,
        );
        const angularDelta =
          ((
            smoothedHeading -
            normalizeDegrees(continuousHeading.current) +
            540
          ) %
            360) -
          180;
        const nextContinuousHeading =
          continuousHeading.current + angularDelta;
        continuousHeading.current = nextContinuousHeading;
        Animated.timing(animatedHeading, {
          toValue: nextContinuousHeading,
          duration: 180,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();

        const now = Date.now();
        if (now - lastHeadingUiUpdate.current >= 100) {
          setHeading(smoothedHeading);
          lastHeadingUiUpdate.current = now;
        }
        setSensorStatus('active');
      };

      const startMagnetometerFallback = async () => {
        if (!active || usedFallback || receivedHeading) return;
        usedFallback = true;
        if (fallbackTimer) clearTimeout(fallbackTimer);
        headingSubscription?.remove();
        headingSubscription = null;
        setSensorSource('magnetometer');

        try {
          const available = await Magnetometer.isAvailableAsync();
          if (!active) return;
          if (!available) {
            setSensorStatus('unavailable');
            return;
          }

          Magnetometer.setUpdateInterval(50);
          magnetometerSubscription = Magnetometer.addListener(({ x, y }) => {
            const rawHeading = normalizeDegrees(
              (Math.atan2(y, x) * 180) / Math.PI,
            );
            updateHeading(rawHeading);
          });
        } catch {
          if (active) setSensorStatus('unavailable');
        }
      };

      const startCompass = async (attempt: number) => {
        setLocationState({
          status: 'loading',
          message: 'Meminta izin lokasi...',
        });
        setSensorStatus('waiting');
        setSensorSource('native');
        filteredHeading.current = null;
        if (attempt > 0) setHeading(0);

        try {
          const permission = await Location.requestForegroundPermissionsAsync();
          if (!active) return;
          if (permission.status !== 'granted') {
            setLocationState({ status: 'denied', message: 'Izin lokasi ditolak' });
            setSensorStatus('unavailable');
            return;
          }

          const servicesEnabled = await Location.hasServicesEnabledAsync();
          if (!active) return;
          if (!servicesEnabled) {
            setLocationState({
              status: 'unavailable',
              message: 'Lokasi perangkat tidak tersedia',
            });
            setSensorStatus('unavailable');
            return;
          }

          const position = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          if (!active) return;

          setQiblaBearing(
            calculateQiblaBearing(
              position.coords.latitude,
              position.coords.longitude,
            ),
          );
          setLocationState({
            status: 'ready',
            message: 'Lokasi berhasil ditemukan',
          });

          fallbackTimer = setTimeout(() => {
            void startMagnetometerFallback();
          }, 2000);

          try {
            const subscription = await Location.watchHeadingAsync(
              (headingObject) => {
                if (!active || usedFallback) return;
                receivedHeading = true;
                if (fallbackTimer) clearTimeout(fallbackTimer);
                const deviceHeading =
                  headingObject.trueHeading >= 0
                    ? headingObject.trueHeading
                    : headingObject.magHeading;
                updateHeading(deviceHeading);
              },
              () => {
                void startMagnetometerFallback();
              },
            );
            if (!active || usedFallback) {
              subscription.remove();
              return;
            }
            headingSubscription = subscription;
          } catch {
            await startMagnetometerFallback();
          }
        } catch {
          if (!active) return;
          setLocationState({
            status: 'unavailable',
            message: 'Lokasi perangkat tidak tersedia',
          });
          setSensorStatus('unavailable');
        }
      };

      void startCompass(calibrationAttempt);

      return () => {
        active = false;
        if (fallbackTimer) clearTimeout(fallbackTimer);
        headingSubscription?.remove();
        magnetometerSubscription?.remove();
        animatedHeading.stopAnimation();
        filteredHeading.current = null;
      };
    }, [animatedHeading, calibrationAttempt]),
  );

  const alignmentDifference =
    qiblaBearing === null || sensorStatus !== 'active'
      ? null
      : shortestAngleDifference(heading, qiblaBearing);
  const aligned = alignmentDifference !== null && alignmentDifference <= 3;

  useEffect(() => {
    if (aligned && !wasAligned.current) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    wasAligned.current = aligned;
  }, [aligned]);

  const dialRotation = animatedHeading.interpolate({
    inputRange: [0, 360],
    outputRange: ['0deg', '-360deg'],
  });
  const pointerRotation = animatedHeading.interpolate({
    inputRange: [0, 360],
    outputRange: [
      `${qiblaBearing ?? 0}deg`,
      `${(qiblaBearing ?? 0) - 360}deg`,
    ],
  });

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
              onRetry={
                locationState.status === 'denied' ? restartCompass : undefined
              }
            />
          ) : null}

          {sensorStatus === 'unavailable' ? (
            <View style={styles.warningCard}>
              <Ionicons
                name="warning-outline"
                size={20}
                color={COLORS.textPrimary}
              />
              <Text style={styles.warningText}>
                Sensor kompas belum tersedia. Periksa izin lokasi dan pastikan
                perangkat mendukung sensor kompas.
              </Text>
            </View>
          ) : null}

          <View style={isTablet ? styles.tabletCompassLayout : undefined}>
            <View
              style={isTablet ? styles.tabletCompassColumn : undefined}>
              <View style={styles.compassWrapper}>
                <Animated.View
                  style={[
                    styles.compassDial,
                    { transform: [{ rotate: dialRotation }] },
                  ]}>
                  <Text style={[styles.cardinal, styles.north]}>U</Text>
                  <Text style={[styles.cardinal, styles.east]}>T</Text>
                  <Text style={[styles.cardinal, styles.south]}>S</Text>
                  <Text style={[styles.cardinal, styles.west]}>B</Text>
                </Animated.View>
                <View pointerEvents="none" style={styles.dialCenter}>
                  <View style={styles.dialCenterBadge}>
                    <Text style={styles.headingDegree}>
                      {sensorStatus === 'active'
                        ? `${heading.toFixed(0)}°`
                        : '--°'}
                    </Text>
                    {qiblaBearing !== null ? (
                      <Text style={styles.qiblaDirection}>
                        {getIndonesianCardinalDirection(qiblaBearing)}
                      </Text>
                    ) : (
                      <Text style={styles.qiblaDirection}>Menunggu lokasi</Text>
                    )}
                  </View>
                </View>
                {qiblaBearing !== null && sensorStatus === 'active' ? (
                  <Animated.View
                    style={[
                      styles.pointerContainer,
                      { transform: [{ rotate: pointerRotation }] },
                    ]}>
                    <Ionicons
                      name="navigate"
                      size={72}
                      color={aligned ? COLORS.secondary : COLORS.primary}
                    />
                  </Animated.View>
                ) : null}
              </View>
            </View>

            <View
              style={[
                styles.readoutColumn,
                isTablet && styles.tabletReadoutColumn,
              ]}>
              <View
                style={[
                  styles.sensorStatusPill,
                  sensorStatus === 'active'
                    ? styles.sensorActive
                    : styles.sensorWaiting,
                ]}>
                <View
                  style={[
                    styles.sensorStatusDot,
                    sensorStatus === 'active'
                      ? styles.sensorActiveDot
                      : styles.sensorWaitingDot,
                  ]}
                />
                <Text
                  style={[
                    styles.sensorStatusText,
                    sensorStatus === 'active'
                      ? styles.sensorActiveText
                      : styles.sensorWaitingText,
                  ]}>
                  {sensorStatus === 'active'
                    ? sensorSource === 'native'
                      ? 'Sensor Aktif'
                      : 'Sensor Aktif (Magnetometer)'
                    : sensorStatus === 'waiting'
                      ? 'Menunggu Sinyal Kompas...'
                      : 'Sensor Kompas Tidak Tersedia'}
                </Text>
              </View>
              <Pressable
                onPress={restartCompass}
                style={styles.recalibrateButton}
                accessibilityRole="button"
                accessibilityLabel="Kalibrasi ulang sensor kompas">
                <Ionicons
                  name="refresh-outline"
                  size={18}
                  color={COLORS.primary}
                />
                <Text style={styles.recalibrateText}>Kalibrasi Ulang</Text>
              </Pressable>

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
                    : sensorStatus !== 'active'
                      ? sensorStatus === 'waiting'
                        ? 'Menunggu sinyal kompas'
                        : 'Sensor kompas tidak aktif'
                      : qiblaBearing === null
                        ? 'Menentukan arah Kiblat'
                        : 'Putar perangkat perlahan'}
                </Text>
              </View>

              <View style={styles.readoutCard}>
                <View style={styles.readoutItem}>
                  <Text style={styles.readoutLabel}>Arah perangkat</Text>
                  <Text style={styles.readoutValue}>
                    {sensorStatus === 'active' ? `${heading.toFixed(1)}°` : '--°'}
                  </Text>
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
  tabletCompassColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compassWrapper: {
    width: 300,
    height: 300,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  compassDial: {
    width: 300,
    height: 300,
    borderRadius: 150,
    borderWidth: 2,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignSelf: 'center',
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
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  dialCenterBadge: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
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
    ...StyleSheet.absoluteFill,
    justifyContent: 'flex-start',
    alignItems: 'center',
    paddingTop: 14,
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
  sensorStatusPill: {
    minHeight: 36,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderRadius: RADIUS.pill,
    paddingHorizontal: SPACING.md,
    marginBottom: SPACING.sm,
  },
  sensorActive: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.success,
  },
  sensorWaiting: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sensorStatusDot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.pill,
  },
  sensorActiveDot: {
    backgroundColor: COLORS.success,
  },
  sensorWaitingDot: {
    backgroundColor: COLORS.textSecondary,
  },
  sensorStatusText: {
    fontSize: TYPOGRAPHY.caption,
    fontWeight: '700',
  },
  sensorActiveText: {
    color: COLORS.success,
  },
  sensorWaitingText: {
    color: COLORS.textSecondary,
  },
  recalibrateButton: {
    minHeight: 44,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  recalibrateText: {
    color: COLORS.primary,
    fontSize: TYPOGRAPHY.body,
    fontWeight: '700',
  },
  readoutColumn: {
    marginTop: SPACING.lg,
  },
  tabletReadoutColumn: {
    flex: 1,
    marginTop: 0,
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
