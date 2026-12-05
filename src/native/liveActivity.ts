import { NativeModules, Platform } from 'react-native';

import { LiveActivityPayload, LiveActivityStatus } from '../tree/types';

interface NativeTreeLiveActivityModule {
  getStatus(): Promise<LiveActivityStatus>;
  requestBackgroundLocationPermission(): Promise<{ locationAuthStatus: string }>;
  setBackgroundKeepAlive(enabled: boolean): Promise<{
    enabled: boolean;
    backgroundGpsActive: boolean;
    locationAuthStatus: string;
  }>;
  startActivity(payload: LiveActivityPayload): Promise<{
    activityId: string;
    backgroundGpsActive?: boolean;
    locationAuthStatus?: string;
    warning?: string;
  }>;
  updateActivity(payload: LiveActivityPayload): Promise<{ updated: boolean; activityId: string | null }>;
  endActivity(): Promise<{ ended: boolean }>;
}

const nativeModule: NativeTreeLiveActivityModule | undefined =
  Platform.OS === 'ios'
    ? (NativeModules.TreeLiveActivityModule as NativeTreeLiveActivityModule | undefined)
    : undefined;

/**
 * Restrained update interval for Live Activities while the app is foregrounded.
 * Apple ActivityKit is NOT designed for continuous 60 FPS animation; 20-second intervals
 * keep system update budgets healthy while creating a subtle twinkling effect.
 */
export const LIVE_ACTIVITY_TWINKLE_INTERVAL_MS = 20_000;

export async function getLiveActivityStatus(): Promise<LiveActivityStatus> {
  if (Platform.OS !== 'ios') {
    return {
      isSupported: false,
      areActivitiesEnabled: false,
      isActive: false,
      activityId: null,
      reason: 'Dynamic Island Live Activities require an iOS 16.2+ device.',
    };
  }

  if (!nativeModule) {
    return {
      isSupported: false,
      areActivitiesEnabled: false,
      isActive: false,
      activityId: null,
      reason:
        'Native ActivityKit bridge not linked. Build the iOS app via Xcode or GitHub Actions rather than Expo Go.',
    };
  }

  return nativeModule.getStatus();
}

export async function startTreeLiveActivity(
  payload: LiveActivityPayload
): Promise<{
  activityId: string;
  backgroundGpsActive?: boolean;
  locationAuthStatus?: string;
  warning?: string;
}> {
  if (!nativeModule) {
    throw new Error(
      'Native Live Activity module is unavailable in this runtime. Use a native iOS build.'
    );
  }
  return nativeModule.startActivity(payload);
}

export async function setBackgroundGpsKeepAlive(
  enabled: boolean
): Promise<{
  enabled: boolean;
  backgroundGpsActive: boolean;
  locationAuthStatus: string;
}> {
  if (!nativeModule) {
    return {
      enabled: false,
      backgroundGpsActive: false,
      locationAuthStatus: 'unsupported',
    };
  }
  return nativeModule.setBackgroundKeepAlive(enabled);
}

export async function requestBackgroundLocationAccess(): Promise<string> {
  if (!nativeModule) {
    return 'unsupported';
  }
  const result = await nativeModule.requestBackgroundLocationPermission();
  return result.locationAuthStatus;
}

export async function updateTreeLiveActivity(
  payload: LiveActivityPayload
): Promise<boolean> {
  if (!nativeModule) {
    return false;
  }
  const result = await nativeModule.updateActivity(payload);
  return result.updated;
}

export async function endTreeLiveActivity(): Promise<boolean> {
  if (!nativeModule) {
    return false;
  }
  const result = await nativeModule.endActivity();
  return result.ended;
}
