import AsyncStorage from '@react-native-async-storage/async-storage';

import { evaluatePrayerSchedule, type BasePrayerTime } from '@/utils/prayerTimeHelper';

export interface PrayerTimeItem {
  id: string;
  name: string;
  time: string;
  isPassed: boolean;
  isNext: boolean;
}

export interface DailySchedule {
  city: string;
  province: string;
  gregorianDate: string;
  hijriDate: string;
  times: PrayerTimeItem[];
}

export interface SelectedLocation {
  provinsi: string;
  kabkota: string;
}

export interface ApiMonthlyScheduleEntry {
  tanggal?: number | string;
  imsak?: string;
  subuh?: string;
  terbit?: string;
  dhuha?: string;
  dzuhur?: string;
  dhuhur?: string;
  ashar?: string;
  maghrib?: string;
  isya?: string;
  hijriah?: string;
  [key: string]: unknown;
}

export interface CachedMonthlySchedule {
  month: number;
  year: number;
  entries: ApiMonthlyScheduleEntry[];
}

const API_BASE = 'https://equran.id/api/v2/shalat';
const LOCATION_KEY = 'selected_location';
const DEFAULT_LOCATION: SelectedLocation = {
  provinsi: 'Banten',
  kabkota: 'Kota Tangerang Selatan',
};

function scheduleCacheKey(location: SelectedLocation, month: number, year: number): string {
  return `schedule_${location.provinsi}_${location.kabkota}_${year}_${month}`;
}

async function readJsonArray(value: string | null): Promise<ApiMonthlyScheduleEntry[]> {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function extractDataArray(payload: unknown): string[] {
  if (!payload || typeof payload !== 'object') return [];
  const data = (payload as { data?: unknown }).data;
  return Array.isArray(data) ? data.filter((item): item is string => typeof item === 'string') : [];
}

function extractMonthlyEntries(payload: unknown): ApiMonthlyScheduleEntry[] {
  if (!payload || typeof payload !== 'object') return [];
  const root = payload as {
    data?: ApiMonthlyScheduleEntry[] | { jadwal?: ApiMonthlyScheduleEntry[] };
  };
  if (Array.isArray(root.data)) return root.data;
  if (root.data && Array.isArray(root.data.jadwal)) return root.data.jadwal;
  return [];
}

export async function fetchProvinces(): Promise<string[]> {
  const response = await fetch(`${API_BASE}/provinsi`, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!response.ok) {
    throw new Error(`Gagal memuat provinsi (${response.status})`);
  }
  const payload = await response.json();
  const provinces = extractDataArray(payload);
  if (!provinces.length) {
    throw new Error('Daftar provinsi tidak tersedia');
  }
  return provinces;
}

export async function fetchCities(provinsi: string): Promise<string[]> {
  const response = await fetch(`${API_BASE}/kabkota`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provinsi }),
  });
  if (!response.ok) {
    throw new Error(`Gagal memuat kabupaten/kota (${response.status})`);
  }
  const payload = await response.json();
  const cities = extractDataArray(payload);
  if (!cities.length) {
    throw new Error('Daftar kabupaten/kota tidak tersedia');
  }
  return cities;
}

export async function fetchMonthlySchedule(
  provinsi: string,
  kabkota: string,
  bulan: number,
  tahun: number,
): Promise<ApiMonthlyScheduleEntry[]> {
  const response = await fetch(API_BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provinsi, kabkota, bulan, tahun }),
  });
  if (!response.ok) {
    throw new Error(`Gagal memuat jadwal shalat (${response.status})`);
  }
  const payload = await response.json();
  const entries = extractMonthlyEntries(payload);
  if (!entries.length) {
    throw new Error('Jadwal bulanan tidak tersedia');
  }
  return entries;
}

export async function getSelectedLocation(): Promise<SelectedLocation> {
  const stored = await AsyncStorage.getItem(LOCATION_KEY);
  if (!stored) return DEFAULT_LOCATION;
  try {
    const parsed = JSON.parse(stored) as Partial<SelectedLocation>;
    if (parsed.provinsi && parsed.kabkota) {
      return { provinsi: parsed.provinsi, kabkota: parsed.kabkota };
    }
  } catch {
    // Gunakan lokasi bawaan jika data tersimpan rusak.
  }
  return DEFAULT_LOCATION;
}

export async function saveSelectedLocation(location: SelectedLocation): Promise<void> {
  await AsyncStorage.setItem(LOCATION_KEY, JSON.stringify(location));
}

export async function getCachedMonthlySchedule(
  location: SelectedLocation,
  month: number,
  year: number,
): Promise<ApiMonthlyScheduleEntry[]> {
  const key = scheduleCacheKey(location, month, year);
  return readJsonArray(await AsyncStorage.getItem(key));
}

export async function getCachedMonthlyScheduleWindow(
  location: SelectedLocation,
  startDate = new Date(),
  days = 7,
): Promise<CachedMonthlySchedule[]> {
  const months = new Map<string, { month: number; year: number }>();
  for (let offset = 0; offset < days; offset += 1) {
    const date = new Date(
      startDate.getFullYear(),
      startDate.getMonth(),
      startDate.getDate() + offset,
    );
    const month = date.getMonth() + 1;
    const year = date.getFullYear();
    months.set(`${year}-${month}`, { month, year });
  }

  return Promise.all(
    Array.from(months.values()).map(async ({ month, year }) => ({
      month,
      year,
      entries: await getCachedMonthlySchedule(location, month, year),
    })),
  );
}

export async function cacheMonthlySchedule(
  location: SelectedLocation,
  month: number,
  year: number,
  entries: ApiMonthlyScheduleEntry[],
): Promise<void> {
  const key = scheduleCacheKey(location, month, year);
  await AsyncStorage.setItem(key, JSON.stringify(entries));
}

export async function clearCachedMonthlySchedule(
  location: SelectedLocation,
  month: number,
  year: number,
): Promise<void> {
  const key = scheduleCacheKey(location, month, year);
  await AsyncStorage.removeItem(key);
}

function formatGregorianDate(date: Date): string {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function formatHijriDate(entry: ApiMonthlyScheduleEntry | undefined, date: Date): string {
  if (typeof entry?.hijriah === 'string' && entry.hijriah.trim()) {
    return entry.hijriah.trim();
  }
  try {
    return new Intl.DateTimeFormat('id-ID-u-ca-islamic', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    return 'Tanggal Hijriah tidak tersedia';
  }
}

function matchesToday(entry: ApiMonthlyScheduleEntry, day: number): boolean {
  if (typeof entry.tanggal === 'number') return entry.tanggal === day;
  if (typeof entry.tanggal !== 'string') return false;
  const match = entry.tanggal.match(/\d+/);
  return match ? Number(match[0]) === day : false;
}

function mapEntryToBaseTimes(entry: ApiMonthlyScheduleEntry): BasePrayerTime[] {
  return [
    { id: 'imsak', name: 'Imsak', time: entry.imsak ?? '--:--' },
    { id: 'subuh', name: 'Subuh', time: entry.subuh ?? '--:--' },
    { id: 'terbit', name: 'Terbit', time: entry.terbit ?? '--:--' },
    { id: 'dhuha', name: 'Dhuha', time: entry.dhuha ?? '--:--' },
    { id: 'dzuhur', name: 'Dzuhur', time: entry.dzuhur ?? entry.dhuhur ?? '--:--' },
    { id: 'ashar', name: 'Ashar', time: entry.ashar ?? '--:--' },
    { id: 'maghrib', name: 'Maghrib', time: entry.maghrib ?? '--:--' },
    { id: 'isya', name: 'Isya', time: entry.isya ?? '--:--' },
  ];
}

export async function getTodaySchedule(
  location?: SelectedLocation,
  forceRefresh = false,
): Promise<DailySchedule> {
  const selected = location ?? (await getSelectedLocation());
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();

  let entries = await getCachedMonthlySchedule(selected, month, year);

  if (!entries.length || forceRefresh) {
    try {
      const freshEntries = await fetchMonthlySchedule(
        selected.provinsi,
        selected.kabkota,
        month,
        year,
      );
      entries = freshEntries;
      await cacheMonthlySchedule(selected, month, year, entries);
    } catch (error) {
      if (!entries.length) throw error;
    }
  }

  const todayEntry = entries.find((entry) => matchesToday(entry, now.getDate()));
  if (!todayEntry) {
    throw new Error('Jadwal shalat untuk hari ini tidak ditemukan');
  }

  const baseTimes = mapEntryToBaseTimes(todayEntry);
  return {
    city: selected.kabkota,
    province: selected.provinsi,
    gregorianDate: formatGregorianDate(now),
    hijriDate: formatHijriDate(todayEntry, now),
    times: evaluatePrayerSchedule(baseTimes, now),
  };
}
