import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  AppStateStatus,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { AsciiTreeView } from './src/components/AsciiTreeView';
import { DynamicIslandPreview } from './src/components/DynamicIslandPreview';
import { SnowOverlay } from './src/components/SnowOverlay';
import {
  endTreeLiveActivity,
  getLiveActivityStatus,
  LIVE_ACTIVITY_TWINKLE_INTERVAL_MS,
  setBackgroundGpsKeepAlive,
  startTreeLiveActivity,
  updateTreeLiveActivity,
} from './src/native/liveActivity';
import { loadPreferences, savePreferences } from './src/storage/preferences';
import {
  ASCII_STYLE_LIST,
  COLOR_THEME_LIST,
  COLOR_THEMES,
  DEFAULT_PREFERENCES,
  SUBTITLE_PRESETS,
  TOTAL_TWINKLE_FRAMES,
  TREE_DESIGN_LIST,
  TREE_DESIGNS,
} from './src/tree/presets';
import {
  buildLiveActivityPayload,
  generateTreeFrame,
} from './src/tree/generator';
import { LiveActivityStatus, TreePreferences } from './src/tree/types';

function MainScreen(): React.JSX.Element {
  const [prefs, setPrefs] = useState<TreePreferences>(DEFAULT_PREFERENCES);
  const [hydrated, setHydrated] = useState(false);

  // Smooth preview frame for the React Native screen (independent of ActivityKit)
  const [previewFrameIdx, setPreviewFrameIdx] = useState(0);

  // Separate restrained frame counter for ActivityKit updates
  const liveActivityFrameRef = useRef(0);
  const lastSyncedPrefsRef = useRef<string | null>(null);
  const [liveStatus, setLiveStatus] = useState<LiveActivityStatus>({
    isSupported: Platform.OS === 'ios',
    areActivitiesEnabled: false,
    isActive: false,
    activityId: null,
  });
  const [busyAction, setBusyAction] = useState<'start' | 'stop' | 'update' | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [appState, setAppState] = useState<AppStateStatus>(AppState.currentState);

  const activeTheme = COLOR_THEMES[prefs.themeId];
  const activeDesign = TREE_DESIGNS[prefs.designId];

  const previewFrame = useMemo(
    () => generateTreeFrame(prefs, previewFrameIdx),
    [prefs, previewFrameIdx]
  );

  // Hydrate saved user preferences + query native ActivityKit status on mount
  useEffect(() => {
    let mounted = true;
    void (async () => {
      const [saved, status] = await Promise.all([
        loadPreferences(),
        getLiveActivityStatus(),
      ]);
      if (!mounted) return;
      setPrefs(saved);
      setLiveStatus(status);
      setHydrated(true);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Persist user preferences locally whenever modified
  useEffect(() => {
    if (!hydrated) return;
    void savePreferences(prefs);
  }, [hydrated, prefs]);

  // Track foreground / background transitions so we only send occasional Live Activity updates while active
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      setAppState(nextState);
      if (nextState === 'active') {
        void getLiveActivityStatus().then(setLiveStatus);
      }
    });
    return () => sub.remove();
  }, []);

  // Main app smooth twinkling preview (runs locally inside the app UI only)
  useEffect(() => {
    if (!prefs.twinklingEnabled) {
      setPreviewFrameIdx(0);
      return;
    }
    const timer = setInterval(() => {
      setPreviewFrameIdx((prev) => (prev + 1) % TOTAL_TWINKLE_FRAMES);
    }, 900);
    return () => clearInterval(timer);
  }, [prefs.twinklingEnabled]);

  // Sync user configuration changes to an already-running Live Activity
  // (skip firing immediately right after startActivity already sent the same prefs)
  useEffect(() => {
    if (!hydrated || !liveStatus.isActive) return;
    const serialized = JSON.stringify(prefs);
    if (lastSyncedPrefsRef.current === serialized) {
      return;
    }
    lastSyncedPrefsRef.current = serialized;
    const payload = buildLiveActivityPayload(prefs, liveActivityFrameRef.current);
    void updateTreeLiveActivity(payload);
  }, [hydrated, liveStatus.isActive, prefs]);

  // Restrained foreground twinkle cadence when Background GPS Keep-Alive is OFF
  // (when Background GPS Keep-Alive is ON, native Swift paces the 15s updates cleanly)
  useEffect(() => {
    if (
      !liveStatus.isActive ||
      !prefs.twinklingEnabled ||
      prefs.backgroundGpsEnabled ||
      appState !== 'active'
    ) {
      return;
    }

    const timer = setInterval(() => {
      liveActivityFrameRef.current =
        (liveActivityFrameRef.current + 1) % TOTAL_TWINKLE_FRAMES;
      const payload = buildLiveActivityPayload(prefs, liveActivityFrameRef.current);
      void updateTreeLiveActivity(payload);
    }, LIVE_ACTIVITY_TWINKLE_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [appState, liveStatus.isActive, prefs]);

  const triggerHaptic = useCallback(() => {
    if (Platform.OS === 'ios') {
      void Haptics.selectionAsync();
    }
  }, []);

  const updatePref = useCallback(
    <K extends keyof TreePreferences>(key: K, value: TreePreferences[K]) => {
      triggerHaptic();
      setPrefs((prev) => ({ ...prev, [key]: value }));
    },
    [triggerHaptic]
  );

  const handleStartLiveActivity = useCallback(async () => {
    setBusyAction('start');
    setFeedback(null);
    try {
      if (Platform.OS === 'ios') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      liveActivityFrameRef.current = previewFrameIdx;
      lastSyncedPrefsRef.current = JSON.stringify(prefs);
      const payload = buildLiveActivityPayload(prefs, liveActivityFrameRef.current);
      const { activityId, backgroundGpsActive, locationAuthStatus, warning } =
        await startTreeLiveActivity(payload);
      setLiveStatus((prev) => ({
        ...prev,
        isSupported: true,
        areActivitiesEnabled: true,
        isActive: true,
        activityId,
        backgroundGpsActive,
        locationAuthStatus,
        reason: warning,
      }));
      setFeedback(
        warning ??
          (prefs.backgroundGpsEnabled
            ? 'Live Activity started with Background GPS Keep-Alive (15s twinkle).'
            : 'Live Activity started in Dynamic Island & Lock Screen.')
      );
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Unable to start Live Activity.';
      setFeedback(msg);
    } finally {
      setBusyAction(null);
    }
  }, [prefs, previewFrameIdx]);

  const handleStopLiveActivity = useCallback(async () => {
    setBusyAction('stop');
    setFeedback(null);
    try {
      triggerHaptic();
      await endTreeLiveActivity();
      setLiveStatus((prev) => ({
        ...prev,
        isActive: false,
        activityId: null,
      }));
      setFeedback('Live Activity stopped.');
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Unable to stop Live Activity.';
      setFeedback(msg);
    } finally {
      setBusyAction(null);
    }
  }, [triggerHaptic]);

  const handleManualTwinkle = useCallback(async () => {
    if (!liveStatus.isActive) return;
    setBusyAction('update');
    try {
      triggerHaptic();
      liveActivityFrameRef.current =
        (liveActivityFrameRef.current + 1) % TOTAL_TWINKLE_FRAMES;
      const payload = buildLiveActivityPayload(prefs, liveActivityFrameRef.current);
      await updateTreeLiveActivity(payload);
      setFeedback(
        `Sent twinkle frame ${liveActivityFrameRef.current + 1}/${TOTAL_TWINKLE_FRAMES} to Dynamic Island.`
      );
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Unable to update Live Activity.';
      setFeedback(msg);
    } finally {
      setBusyAction(null);
    }
  }, [liveStatus.isActive, prefs, triggerHaptic]);

  const handleToggleBackgroundGps = useCallback(
    async (enabled: boolean) => {
      updatePref('backgroundGpsEnabled', enabled);
      try {
        const res = await setBackgroundGpsKeepAlive(enabled);
        setLiveStatus((prev) => ({
          ...prev,
          backgroundGpsActive: res.backgroundGpsActive,
          locationAuthStatus: res.locationAuthStatus,
        }));
        if (enabled && res.locationAuthStatus === 'denied') {
          setFeedback(
            'Location permission is denied. Enable "Always" in iOS Settings -> ASCII Christmas Tree -> Location for background twinkling.'
          );
        } else if (enabled) {
          setFeedback(
            'Background GPS Keep-Alive enabled. Choose "Always Allow" in iOS Settings for uninterrupted background twinkling.'
          );
        }
      } catch {
        // Non-iOS or unlinked runtime
      }
    },
    [updatePref]
  );

  const locationStatusLabel = useMemo(() => {
    switch (liveStatus.locationAuthStatus) {
      case 'authorizedAlways':
        return 'GPS: Always Allowed';
      case 'authorizedWhenInUse':
        return 'GPS: When In Use (set Always in Settings)';
      case 'denied':
        return 'GPS: Denied in iOS Settings';
      case 'restricted':
        return 'GPS: Restricted';
      default:
        return prefs.backgroundGpsEnabled ? 'GPS: Permission Requested' : 'GPS: Off';
    }
  }, [liveStatus.locationAuthStatus, prefs.backgroundGpsEnabled]);

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: activeTheme.backgroundHex }]}
      edges={['top', 'left', 'right']}
    >
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={[styles.kicker, { color: activeTheme.accentHex }]}>
            DYNAMIC ISLAND LIVE ACTIVITY
          </Text>
          <Text style={styles.title}>ASCII Christmas Tree</Text>
          <Text style={styles.subtitle}>
            Minimal festive ASCII art for your Dynamic Island and Lock Screen.
          </Text>
        </View>

        {/* Main ASCII Christmas Tree Stage */}
        <View
          style={[
            styles.heroCard,
            {
              backgroundColor: activeTheme.cardHex,
              borderColor: `${activeTheme.accentHex}40`,
            },
          ]}
        >
          <SnowOverlay
            enabled={prefs.snowfallEnabled}
            color={activeTheme.snowHex}
          />
          <View style={styles.heroTopMeta}>
            <Text style={[styles.heroDesignName, { color: activeTheme.starHex }]}>
              {activeDesign.name}
            </Text>
            <View
              style={[
                styles.liveBadge,
                {
                  backgroundColor: liveStatus.isActive
                    ? `${activeTheme.accentHex}29`
                    : 'rgba(255,255,255,0.07)',
                },
              ]}
            >
              <View
                style={[
                  styles.liveDot,
                  {
                    backgroundColor: liveStatus.isActive
                      ? activeTheme.accentHex
                      : '#64748B',
                  },
                ]}
              />
              <Text style={styles.liveBadgeText}>
                {liveStatus.isActive ? 'Island Active' : 'Island Idle'}
              </Text>
            </View>
          </View>

          <View style={styles.heroTreeContainer}>
            <AsciiTreeView
              lines={previewFrame.lines}
              theme={activeTheme}
              fontSize={22}
              lineHeight={28}
              glow
            />
          </View>

          <Text style={[styles.heroSubtitle, { color: activeTheme.snowHex }]}>
            {prefs.subtitle}
          </Text>
        </View>

        {/* Live Activity Action Buttons */}
        <View style={styles.actionStack}>
          <View style={styles.primaryActionsRow}>
            <Pressable
              onPress={() => void handleStartLiveActivity()}
              disabled={busyAction !== null}
              style={({ pressed }) => [
                styles.primaryButton,
                {
                  backgroundColor: activeTheme.accentHex,
                  opacity: pressed || busyAction !== null ? 0.78 : 1,
                },
              ]}
            >
              <Text style={styles.primaryButtonText}>
                {busyAction === 'start'
                  ? 'Starting...'
                  : liveStatus.isActive
                    ? 'Restart Live Activity'
                    : 'Start Live Activity'}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => void handleStopLiveActivity()}
              disabled={busyAction !== null || !liveStatus.isActive}
              style={({ pressed }) => [
                styles.secondaryButton,
                {
                  borderColor: liveStatus.isActive
                    ? 'rgba(248,113,113,0.55)'
                    : 'rgba(255,255,255,0.12)',
                  opacity:
                    !liveStatus.isActive || busyAction !== null
                      ? 0.42
                      : pressed
                        ? 0.75
                        : 1,
                },
              ]}
            >
              <Text style={styles.secondaryButtonText}>
                {busyAction === 'stop' ? 'Stopping...' : 'Stop'}
              </Text>
            </Pressable>
          </View>

          {liveStatus.isActive && (
            <Pressable
              onPress={() => void handleManualTwinkle()}
              disabled={busyAction !== null}
              style={({ pressed }) => [
                styles.twinkleNowButton,
                {
                  borderColor: `${activeTheme.starHex}55`,
                  backgroundColor: `${activeTheme.starHex}14`,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Text style={[styles.twinkleNowText, { color: activeTheme.starHex }]}>
                ✦ Push Next Twinkle Frame to Dynamic Island
              </Text>
            </Pressable>
          )}

          {(feedback || liveStatus.reason) && (
            <View style={styles.statusNotice}>
              <Text style={styles.statusNoticeText}>
                {feedback ?? liveStatus.reason}
              </Text>
            </View>
          )}
        </View>

        {/* Interactive Dynamic Island Layout Previews */}
        <DynamicIslandPreview
          frame={previewFrame}
          theme={activeTheme}
          design={activeDesign}
          prefs={prefs}
        />

        {/* Tree Design Selector */}
        <View style={[styles.sectionCard, { backgroundColor: activeTheme.cardHex }]}>
          <Text style={styles.sectionHeading}>Tree Design</Text>
          <View style={styles.chipGrid}>
            {TREE_DESIGN_LIST.map((design) => {
              const selected = prefs.designId === design.id;
              return (
                <Pressable
                  key={design.id}
                  onPress={() => updatePref('designId', design.id)}
                  style={[
                    styles.designCard,
                    selected && {
                      borderColor: activeTheme.accentHex,
                      backgroundColor: `${activeTheme.accentHex}22`,
                    },
                  ]}
                >
                  <Text style={styles.designCardTitle}>{design.name}</Text>
                  <Text style={styles.designCardTagline} numberOfLines={2}>
                    {design.tagline}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Color Theme Selector */}
        <View style={[styles.sectionCard, { backgroundColor: activeTheme.cardHex }]}>
          <Text style={styles.sectionHeading}>Color Palette</Text>
          <View style={styles.themeList}>
            {COLOR_THEME_LIST.map((theme) => {
              const selected = prefs.themeId === theme.id;
              return (
                <Pressable
                  key={theme.id}
                  onPress={() => updatePref('themeId', theme.id)}
                  style={[
                    styles.themeRow,
                    selected && {
                      borderColor: theme.accentHex,
                      backgroundColor: `${theme.accentHex}1F`,
                    },
                  ]}
                >
                  <View style={styles.swatches}>
                    <View style={[styles.swatchDot, { backgroundColor: theme.foliageHex }]} />
                    <View style={[styles.swatchDot, { backgroundColor: theme.starHex }]} />
                    <View
                      style={[
                        styles.swatchDot,
                        { backgroundColor: theme.ornamentPrimaryHex },
                      ]}
                    />
                  </View>
                  <View style={styles.themeMeta}>
                    <Text style={styles.themeName}>{theme.name}</Text>
                    <Text style={styles.themeDesc}>{theme.description}</Text>
                  </View>
                  {selected && (
                    <Text style={[styles.selectedMark, { color: theme.accentHex }]}>
                      ✓
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* ASCII Character Style Selector */}
        <View style={[styles.sectionCard, { backgroundColor: activeTheme.cardHex }]}>
          <Text style={styles.sectionHeading}>ASCII Character Style</Text>
          <View style={styles.styleRow}>
            {ASCII_STYLE_LIST.map((style) => {
              const selected = prefs.styleId === style.id;
              return (
                <Pressable
                  key={style.id}
                  onPress={() => updatePref('styleId', style.id)}
                  style={[
                    styles.styleChip,
                    selected && {
                      borderColor: activeTheme.accentHex,
                      backgroundColor: `${activeTheme.accentHex}24`,
                    },
                  ]}
                >
                  <Text style={styles.styleChipTitle}>{style.name}</Text>
                  <Text style={styles.styleChipSample}>
                    {style.stars[0]} {style.leftEdge}
                    {style.ornamentA[0]}
                    {style.foliage}
                    {style.rightEdge}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Effects & Festive Subtitle */}
        <View style={[styles.sectionCard, { backgroundColor: activeTheme.cardHex }]}>
          <Text style={styles.sectionHeading}>Atmosphere & Effects</Text>

          <View style={styles.toggleRow}>
            <View style={styles.toggleCopy}>
              <Text style={styles.toggleTitle}>Twinkling Lights</Text>
              <Text style={styles.toggleSubtitle}>
                Smooth shimmer in-app; restrained 20s state updates in Live Activity.
              </Text>
            </View>
            <Switch
              value={prefs.twinklingEnabled}
              onValueChange={(val) => updatePref('twinklingEnabled', val)}
              trackColor={{ false: '#334155', true: activeTheme.accentHex }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.toggleRow}>
            <View style={styles.toggleCopy}>
              <Text style={styles.toggleTitle}>Snowfall Effect</Text>
              <Text style={styles.toggleSubtitle}>
                Adds gentle drifting snow characters around the tree margins.
              </Text>
            </View>
            <Switch
              value={prefs.snowfallEnabled}
              onValueChange={(val) => updatePref('snowfallEnabled', val)}
              trackColor={{ false: '#334155', true: activeTheme.accentHex }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.toggleRow}>
            <View style={styles.toggleCopy}>
              <Text style={styles.toggleTitle}>Background Keep-Alive (GPS)</Text>
              <Text style={styles.toggleSubtitle}>
                Listens to low-power location updates so native Swift keeps twinkling the Dynamic Island every 15s in the background ({locationStatusLabel}).
              </Text>
            </View>
            <Switch
              value={prefs.backgroundGpsEnabled}
              onValueChange={(val) => void handleToggleBackgroundGps(val)}
              trackColor={{ false: '#334155', true: activeTheme.accentHex }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={styles.divider} />

          <Text style={styles.subLabel}>Live Activity Caption</Text>
          <View style={styles.captionWrap}>
            {SUBTITLE_PRESETS.map((caption) => {
              const selected = prefs.subtitle === caption;
              return (
                <Pressable
                  key={caption}
                  onPress={() => updatePref('subtitle', caption)}
                  style={[
                    styles.captionChip,
                    selected && {
                      borderColor: activeTheme.accentHex,
                      backgroundColor: `${activeTheme.accentHex}22`,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.captionText,
                      selected && { color: '#FFFFFF', fontWeight: '700' },
                    ]}
                  >
                    {caption}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* ActivityKit Transparency Card */}
        <View style={styles.infoFooter}>
          <Text style={styles.infoFooterTitle}>About Dynamic Island Updates</Text>
          <Text style={styles.infoFooterBody}>
            Apple ActivityKit does not run continuous 60 FPS animations in the
            Dynamic Island. While this app is open with Twinkling enabled, it
            sends occasional ASCII frame updates every 20 seconds to respect iOS
            battery and update budgets. When backgrounded, the tree stays crisp
            and vibrant in its static glowing state.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

export default function App(): React.JSX.Element {
  return (
    <SafeAreaProvider>
      <MainScreen />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 42,
    gap: 18,
  },
  header: {
    gap: 4,
    paddingTop: 4,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  title: {
    color: '#F8FAFC',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  subtitle: {
    color: '#94A3B8',
    fontSize: 14,
    lineHeight: 20,
  },
  heroCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    overflow: 'hidden',
    alignItems: 'center',
    gap: 14,
  },
  heroTopMeta: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroDesignName: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  liveBadgeText: {
    color: '#E2E8F0',
    fontSize: 11,
    fontWeight: '600',
  },
  heroTreeContainer: {
    paddingVertical: 14,
    minHeight: 196,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroSubtitle: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.4,
    opacity: 0.9,
  },
  actionStack: {
    gap: 10,
  },
  primaryActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  primaryButton: {
    flex: 1,
    paddingVertical: 15,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: '#04120B',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  secondaryButton: {
    paddingHorizontal: 22,
    paddingVertical: 15,
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,0.04)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: '#FCA5A5',
    fontSize: 15,
    fontWeight: '700',
  },
  twinkleNowButton: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 11,
    alignItems: 'center',
  },
  twinkleNowText: {
    fontSize: 13,
    fontWeight: '700',
  },
  statusNotice: {
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.05)',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  statusNoticeText: {
    color: '#CBD5E1',
    fontSize: 12,
    lineHeight: 17,
  },
  sectionCard: {
    borderRadius: 20,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  sectionHeading: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '700',
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  designCard: {
    width: '48%',
    flexGrow: 1,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    backgroundColor: 'rgba(255,255,255,0.03)',
    padding: 12,
    gap: 4,
  },
  designCardTitle: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '700',
  },
  designCardTagline: {
    color: '#94A3B8',
    fontSize: 11,
    lineHeight: 15,
  },
  themeList: {
    gap: 8,
  },
  themeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 11,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    backgroundColor: 'rgba(255,255,255,0.02)',
  },
  swatches: {
    flexDirection: 'row',
    gap: 4,
  },
  swatchDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  themeMeta: {
    flex: 1,
    gap: 2,
  },
  themeName: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '700',
  },
  themeDesc: {
    color: '#94A3B8',
    fontSize: 11,
  },
  selectedMark: {
    fontSize: 16,
    fontWeight: '800',
  },
  styleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  styleChip: {
    width: '48%',
    flexGrow: 1,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    backgroundColor: 'rgba(255,255,255,0.03)',
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 4,
  },
  styleChipTitle: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '700',
  },
  styleChipSample: {
    color: '#CBD5E1',
    fontSize: 12,
    fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }),
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  toggleCopy: {
    flex: 1,
    gap: 2,
  },
  toggleTitle: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '600',
  },
  toggleSubtitle: {
    color: '#94A3B8',
    fontSize: 12,
    lineHeight: 16,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  subLabel: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '600',
  },
  captionWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  captionChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  captionText: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '500',
  },
  infoFooter: {
    borderRadius: 16,
    padding: 14,
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    gap: 6,
  },
  infoFooterTitle: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '700',
  },
  infoFooterBody: {
    color: '#94A3B8',
    fontSize: 12,
    lineHeight: 18,
  },
});
