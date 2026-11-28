import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import {
  AndroidImportance,
  SchedulableTriggerInputTypes,
} from 'expo-notifications';
import { Platform } from 'react-native';

import { COLORS } from '@/constants/theme';
import type {
  ApiMonthlyScheduleEntry,
  CachedMonthlySchedule,
} from '@/services/prayerService';

export type PrayerReminderKey =
  | 'subuh'
  | 'dzuhur'
  | 'ashar'
  | 'maghrib'
  | 'isya';

export type PrayerReminderPreferences = Record<PrayerReminderKey, boolean>;

export const REMINDER_PREFERENCES_KEY = 'prayer_reminder_preferences';

export const DEFAULT_PRAYER_REMINDERS: PrayerReminderPreferences = {
  subuh: true,
  dzuhur: true,
  ashar: true,
  maghrib: true,
  isya: true,
};

const PRAYERS: { key: PrayerReminderKey; name: string }[] = [
  { key: 'subuh', name: 'Subuh' },
  { key: 'dzuhur', name: 'Dzuhur' },
  { key: 'ashar', name: 'Ashar' },
  { key: 'maghrib', name: 'Maghrib' },
  { key: 'isya', name: 'Isya' },
];

const ANDROID_CHANNEL_ID = 'prayer-reminders';
const isExpoGo =
  Constants.appOwnership === 'expo' ||
  Constants.executionEnvironment === 'storeClient';
let notificationSyncQueue: Promise<void> = Promise.resolve();

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function getPrayerReminderPreferences(): Promise<PrayerReminderPreferences> {
  const stored = await AsyncStorage.getItem(REMINDER_PREFERENCES_KEY);
  if (!stored) return DEFAULT_PRAYER_REMINDERS;

  const parsed: unknown = JSON.parse(stored);
  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('Preferensi pengingat yang tersimpan tidak valid.');
  }

  const saved = parsed as Record<string, unknown>;
  return {
    subuh:
      typeof saved.subuh === 'boolean'
        ? saved.subuh
        : DEFAULT_PRAYER_REMINDERS.subuh,
    dzuhur:
      typeof saved.dzuhur === 'boolean'
        ? saved.dzuhur
        : DEFAULT_PRAYER_REMINDERS.dzuhur,
    ashar:
      typeof saved.ashar === 'boolean'
        ? saved.ashar
        : DEFAULT_PRAYER_REMINDERS.ashar,
    maghrib:
      typeof saved.maghrib === 'boolean'
        ? saved.maghrib
        : DEFAULT_PRAYER_REMINDERS.maghrib,
    isya:
      typeof saved.isya === 'boolean'
        ? saved.isya
        : DEFAULT_PRAYER_REMINDERS.isya,
  };
}

async function configureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android' || isExpoGo) return;

  try {
    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
      name: 'Pengingat Waktu Sholat',
      importance: AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: COLORS.primary,
      enableVibrate: true,
    });
  } catch (channelError) {
    console.warn('Skipped notification channel setup:', channelError);
  }
}

export async function requestNotificationPermissions(): Promise<boolean> {
  await configureAndroidChannel();
  const permissions = await Notifications.requestPermissionsAsync();
  return permissions.granted || permissions.status === 'granted';
}

function parseScheduleDate(
  value: ApiMonthlyScheduleEntry['tanggal'],
): { day: number; month?: number; year?: number } | null {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value >= 1 && value <= 31
      ? { day: value }
      : null;
  }
  if (typeof value !== 'string') return null;

  const isoDate = value.match(/^\s*(\d{4})[-/](\d{1,2})[-/](\d{1,2})\s*$/);
  if (isoDate) {
    return {
      year: Number(isoDate[1]),
      month: Number(isoDate[2]),
      day: Number(isoDate[3]),
    };
  }

  const localizedDate = value.match(/^\s*(\d{1,2})[-/](\d{1,2})[-/](\d{4})\s*$/);
  if (localizedDate) {
    return {
      day: Number(localizedDate[1]),
      month: Number(localizedDate[2]),
      year: Number(localizedDate[3]),
    };
  }

  const day = value.match(/\d{1,2}/);
  if (!day) return null;
  const dayNumber = Number(day[1]);
  return dayNumber >= 1 && dayNumber <= 31 ? { day: dayNumber } : null;
}

function findScheduleEntry(
  schedules: CachedMonthlySchedule[],
  date: Date,
): ApiMonthlyScheduleEntry | undefined {
  const month = date.getMonth() + 1;
  const year = date.getFullYear();
  const schedule = schedules.find(
    (item) => item.month === month && item.year === year,
  );
  return schedule?.entries.find((entry) => {
    const scheduleDate = parseScheduleDate(entry.tanggal);
    return (
      scheduleDate?.day === date.getDate() &&
      (scheduleDate.month === undefined || scheduleDate.month === month) &&
      (scheduleDate.year === undefined || scheduleDate.year === year)
    );
  });
}

function getTriggerDate(date: Date, time: string): Date | null {
  const match = time.match(/^\s*(\d{1,2}):(\d{2})(?::\d{2})?\s*$/);
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;

  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    hours,
    minutes,
    0,
    0,
  );
}

async function syncPrayerNotificationsNow(
  monthlySchedule: CachedMonthlySchedule[],
  enabledPrayers: PrayerReminderPreferences,
  cityName: string,
): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
  await configureAndroidChannel();

  const permissions = await Notifications.getPermissionsAsync();
  if (!permissions.granted && permissions.status !== 'granted') return;

  const today = new Date();
  for (let offset = 0; offset < 7; offset += 1) {
    const date = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() + offset,
    );
    const entry = findScheduleEntry(monthlySchedule, date);
    if (!entry) continue;

    for (const prayer of PRAYERS) {
      if (!enabledPrayers[prayer.key]) continue;

      const time = entry[prayer.key];
      if (typeof time !== 'string') continue;
      const triggerDate = getTriggerDate(date, time);
      if (!triggerDate || triggerDate.getTime() <= Date.now()) continue;

      await Notifications.scheduleNotificationAsync({
        content: {
          title: `Waktu ${prayer.name} telah tiba`,
          body: `Saatnya menunaikan sholat ${prayer.name} (${time}) untuk wilayah ${cityName}. Tepat Waktu, Tepat Arah.`,
          sound: true,
          ...(Platform.OS === 'android' && !isExpoGo
            ? { channelId: ANDROID_CHANNEL_ID }
            : {}),
        },
        trigger: {
          type: SchedulableTriggerInputTypes.DATE,
          date: triggerDate,
        },
      });
    }
  }
}

export function syncPrayerNotifications(
  monthlySchedule: CachedMonthlySchedule[],
  enabledPrayers: PrayerReminderPreferences,
  cityName: string,
): Promise<void> {
  const sync = () =>
    syncPrayerNotificationsNow(monthlySchedule, enabledPrayers, cityName);
  const queuedSync = notificationSyncQueue.then(sync, sync);
  notificationSyncQueue = queuedSync.then(
    () => undefined,
    () => undefined,
  );
  return queuedSync;
}

export async function sendTestNotification(): Promise<void> {
  await configureAndroidChannel();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Uji Notifikasi NujuWaktu',
      body: 'Notifikasi berfungsi. Tepat Waktu, Tepat Arah.',
      sound: true,
      ...(Platform.OS === 'android' && !isExpoGo
        ? { channelId: ANDROID_CHANNEL_ID }
        : {}),
    },
    trigger: {
      type: SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 3,
    },
  });
}
