import type { PrayerTimeItem } from '@/services/prayerService';

export type BasePrayerTime = Omit<PrayerTimeItem, 'isPassed' | 'isNext'>;

function parseScheduleTime(time: string, date: Date, addDay = 0): Date {
  const parts = time.split(':');
  if (parts.length !== 2) {
    throw new Error(`Format waktu shalat tidak valid: ${time}`);
  }

  const hours = Number(parts[0]);
  const minutes = Number(parts[1]);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    throw new Error(`Format waktu shalat tidak valid: ${time}`);
  }

  const timestamp = new Date(date);
  timestamp.setDate(timestamp.getDate() + addDay);
  timestamp.setHours(hours, minutes, 0, 0);
  return timestamp;
}

export function evaluatePrayerSchedule(
  baseTimes: BasePrayerTime[],
  now: Date,
): PrayerTimeItem[] {
  const passedTimestamps = baseTimes.map((item) => ({
    item,
    timestamp: parseScheduleTime(item.time, now),
  }));

  const upcomingIndex = passedTimestamps.findIndex(
    ({ timestamp }) => timestamp.getTime() > now.getTime(),
  );

  if (upcomingIndex === -1) {
    return baseTimes.map((item) => ({
      ...item,
      isPassed: true,
      isNext: item.id === 'subuh',
    }));
  }

  return passedTimestamps.map(({ item, timestamp }, index) => ({
    ...item,
    isPassed: timestamp.getTime() <= now.getTime(),
    isNext: index === upcomingIndex,
  }));
}

export function getUpcomingPrayerTimestamp(
  times: PrayerTimeItem[],
  now: Date,
): number | null {
  const upcoming = times.find((item) => item.isNext);
  if (!upcoming) return null;

  const todayTimestamp = parseScheduleTime(upcoming.time, now);
  if (todayTimestamp.getTime() > now.getTime()) {
    return todayTimestamp.getTime();
  }

  return parseScheduleTime(upcoming.time, now, 1).getTime();
}
