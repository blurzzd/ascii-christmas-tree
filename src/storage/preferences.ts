import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  ASCII_STYLES,
  COLOR_THEMES,
  DEFAULT_PREFERENCES,
  TREE_DESIGNS,
} from '../tree/presets';
import {
  AsciiStyleId,
  ColorThemeId,
  TreeDesignId,
  TreePreferences,
} from '../tree/types';

const STORAGE_KEY = '@ascii_christmas_tree:preferences:v1';

function isValidDesign(value: unknown): value is TreeDesignId {
  return typeof value === 'string' && value in TREE_DESIGNS;
}

function isValidStyle(value: unknown): value is AsciiStyleId {
  return typeof value === 'string' && value in ASCII_STYLES;
}

function isValidTheme(value: unknown): value is ColorThemeId {
  return typeof value === 'string' && value in COLOR_THEMES;
}

export async function loadPreferences(): Promise<TreePreferences> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return DEFAULT_PREFERENCES;
    }

    const parsed = JSON.parse(raw) as Partial<TreePreferences>;

    return {
      designId: isValidDesign(parsed.designId)
        ? parsed.designId
        : DEFAULT_PREFERENCES.designId,
      styleId: isValidStyle(parsed.styleId)
        ? parsed.styleId
        : DEFAULT_PREFERENCES.styleId,
      themeId: isValidTheme(parsed.themeId)
        ? parsed.themeId
        : DEFAULT_PREFERENCES.themeId,
      twinklingEnabled:
        typeof parsed.twinklingEnabled === 'boolean'
          ? parsed.twinklingEnabled
          : DEFAULT_PREFERENCES.twinklingEnabled,
      snowfallEnabled:
        typeof parsed.snowfallEnabled === 'boolean'
          ? parsed.snowfallEnabled
          : DEFAULT_PREFERENCES.snowfallEnabled,
      backgroundGpsEnabled:
        typeof parsed.backgroundGpsEnabled === 'boolean'
          ? parsed.backgroundGpsEnabled
          : DEFAULT_PREFERENCES.backgroundGpsEnabled,
      subtitle:
        typeof parsed.subtitle === 'string' && parsed.subtitle.trim().length > 0
          ? parsed.subtitle.slice(0, 28)
          : DEFAULT_PREFERENCES.subtitle,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export async function savePreferences(prefs: TreePreferences): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore transient local storage errors without crashing UI
  }
}
