# NujuWaktu - Permanent Development Standard

These instructions are mandatory for every change made to the NujuWaktu application.

## Identity

- App name: **NujuWaktu**
- Tagline: **"Tepat Waktu, Tepat Arah."**
- Build a modern Islamic prayer-times and Qibla-compass mobile experience for Gen Z and Millennials.
- Use clean, natural Indonesian for every user-facing UI label, heading, tooltip, placeholder, alert, error, empty state, and notification.

## Tech Stack

- Use React Native with the latest Expo SDK.
- Use Expo Router and keep routes in `src/app/`.
- Use strict TypeScript; do not use `any` unless no typed alternative exists and document the exception.
- Keep non-route code in appropriate folders outside `src/app/`.
- Prefer native React Native APIs and Expo modules.
- Keep dependencies SDK-compatible by using `npx expo install <package>`.

## Native UI Requirements

- NEVER use web HTML tags such as `<div>`, `<span>`, `<p>`, `<button>`, or `<h1>`.
- Always use React Native components, including `<View>`, `<Text>`, `<Pressable>`, `<ScrollView>`, and `SafeAreaView` from `react-native-safe-area-context`.
- Use `@expo/vector-icons` for iconography; prefer `Ionicons` or `Feather`.
- All UI and tab bar icons MUST use the pre-installed `@expo/vector-icons` library (prefer `Ionicons`) or existing static image assets inside `assets/images/`.
- NEVER create custom SVG icon components or install/use `react-native-svg` for app icons.
- NEVER create custom icon wrappers that generate SVG; use native vector icons or existing local image assets only.
- NEVER use standard emojis as UI icons.
- Do not place text in a pressable or interactive control through raw HTML-style elements.

## Color System

Use centralized design tokens for all application colors:

- Primary: `#0052D4`
- Primary Dark: `#003994`
- Secondary / Warm Gold: `#FFCC33`
- Tertiary / Main Background: `#F4F7FB`
- Surface / Card: `#FFFFFF`
- Subtle Border: `#E2E8F0`
- Text Primary: `#0F172A`
- Text Secondary: `#64748B`

White text on `#FFCC33` is strictly forbidden. Text and icons placed on `#FFCC33` must use dark contrast from `#0F172A` or `#003994`.

## Theme and Tokens

- Store centralized color, spacing, radius, and typography tokens in `src/constants/theme.ts`.
- Import theme tokens instead of duplicating literal design values in components.
- Preserve the NujuWaktu palette across light and dark UI states; do not introduce arbitrary replacement colors.
- Use consistent spacing, corner radii, and typography scales.

## Responsive Layout

- Use `useWindowDimensions()` to detect screen width dynamically.
- Mobile layout, when `width < 768`:
  - Use a single-column vertical layout.
  - Use thumb-friendly spacing and readable content widths.
  - Ensure every touch target is at least `44x44px`.
- Tablet layout, when `width >= 768`:
  - Use an adaptive 2-column Split View layout.
  - Wrap content in a centered container with `maxWidth: 1024` and `alignSelf: 'center'`.
  - Prevent cards and other content from over-stretching.
- Adapt navigation, spacing, card grids, and text wrapping to the available width.
- Preserve usable spacing and controls across phone and tablet orientations.

## Code Architecture

- Isolate data fetching and API logic inside `src/services/`.
- Put reusable UI components inside `src/components/`.
- Use Expo Router layouts and routes inside `src/app/`.
- Keep network transformations, external API clients, prayer-time calculations, and location/Qibla data services outside screen components.
- Separate reusable logic from presentation when practical and avoid duplicating components or calculations.

## Loading, Error, and Permission States

- Always handle loading, error, empty, and retry states gracefully.
- For GPS location access, implement and preserve:
  - Permission-requesting state.
  - Granted state.
  - Denied state with a clear Indonesian explanation and an actionable retry or settings path where supported.
  - Device-location disabled or unavailable states.
- For magnetometer and compass sensors:
  - Handle unavailable hardware, unsupported features, sensor startup failures, calibration needs, and denied or restricted access gracefully.
  - Never present a false or frozen Qibla direction while sensor data is unavailable.
- Display Indonesian recovery copy and provide safe fallback UI instead of silently failing.

## Engineering Quality

- Run `npx expo lint` and `npx tsc --noEmit` before completing an implementation.
- Validate behavior on both mobile and tablet layouts.
- Validate permission and sensor flows on Android and iOS where applicable.
- Add focused tests for behavior this change introduces or fixes when the project test setup supports it.
- Make accessible, keyboard-compatible, and screen-reader-friendly controls when supported by React Native.
- Prefer concise, readable code and avoid unrelated refactors.
