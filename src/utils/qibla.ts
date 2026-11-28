const KAABA_LATITUDE = 21.4225;
const KAABA_LONGITUDE = 39.8262;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

function toDegrees(radians: number): number {
  return (radians * 180) / Math.PI;
}

export function normalizeDegrees(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

export function calculateQiblaBearing(latitude: number, longitude: number): number {
  const userLatitude = toRadians(latitude);
  const kaabaLatitude = toRadians(KAABA_LATITUDE);
  const longitudeDifference = toRadians(KAABA_LONGITUDE - longitude);

  const y = Math.sin(longitudeDifference) * Math.cos(kaabaLatitude);
  const x =
    Math.cos(userLatitude) * Math.sin(kaabaLatitude) -
    Math.sin(userLatitude) *
      Math.cos(kaabaLatitude) *
      Math.cos(longitudeDifference);

  return normalizeDegrees(toDegrees(Math.atan2(y, x)));
}

export function getIndonesianCardinalDirection(bearing: number): string {
  const normalized = normalizeDegrees(bearing);
  const directions = [
    'Utara',
    'Timur Laut',
    'Timur',
    'Tenggara',
    'Selatan',
    'Barat Daya',
    'Barat',
    'Barat Laut',
  ];
  const index = Math.round(normalized / 45) % directions.length;
  return directions[index];
}
