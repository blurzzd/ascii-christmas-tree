import React, { useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  ColorTheme,
  RenderedTreeFrame,
  TreeDesign,
  TreePreferences,
} from '../tree/types';
import { AsciiTreeView } from './AsciiTreeView';

type PreviewMode = 'compact' | 'expanded' | 'minimal' | 'lockscreen';

interface DynamicIslandPreviewProps {
  frame: RenderedTreeFrame;
  theme: ColorTheme;
  design: TreeDesign;
  prefs: TreePreferences;
}

const MONO_FONT = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

const MODES: { id: PreviewMode; label: string }[] = [
  { id: 'compact', label: 'Compact' },
  { id: 'expanded', label: 'Expanded' },
  { id: 'minimal', label: 'Minimal' },
  { id: 'lockscreen', label: 'Lock Screen' },
];

export const DynamicIslandPreview: React.FC<DynamicIslandPreviewProps> = ({
  frame,
  theme,
  design,
  prefs,
}) => {
  const [mode, setMode] = useState<PreviewMode>('expanded');

  return (
    <View style={[styles.wrapper, { backgroundColor: theme.cardHex, borderColor: `${theme.accentHex}33` }]}>
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>Dynamic Island Preview</Text>
        <Text style={[styles.badgeText, { color: theme.accentHex }]}>
          {prefs.twinklingEnabled ? 'Twinkle Frame ' + (frame.frameIndex + 1) : 'Static'}
        </Text>
      </View>

      <View style={styles.tabRow}>
        {MODES.map((item) => {
          const active = mode === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => setMode(item.id)}
              style={[
                styles.tabButton,
                active && { backgroundColor: `${theme.accentHex}29`, borderColor: theme.accentHex },
              ]}
            >
              <Text
                style={[
                  styles.tabLabel,
                  active && { color: '#FFFFFF', fontWeight: '700' },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.stage}>
        {mode === 'compact' && (
          <View style={styles.compactPill}>
            <View style={styles.compactLeading}>
              <Text
                style={[
                  styles.compactMono,
                  { color: theme.foliageHex, fontFamily: MONO_FONT },
                ]}
              >
                {frame.compactLeading}
              </Text>
            </View>
            <View style={styles.cameraLens} />
            <View style={styles.compactTrailing}>
              <Text
                style={[
                  styles.compactMono,
                  { color: theme.starHex, fontFamily: MONO_FONT },
                ]}
              >
                {frame.compactTrailing}
              </Text>
            </View>
          </View>
        )}

        {mode === 'minimal' && (
          <View style={styles.minimalRow}>
            <View style={styles.minimalPrimaryPill}>
              <View style={styles.cameraLens} />
            </View>
            <View style={styles.minimalBubble}>
              <Text
                style={[
                  styles.minimalStar,
                  {
                    color: theme.starHex,
                    fontFamily: MONO_FONT,
                    textShadowColor: theme.starHex,
                    textShadowRadius: 6,
                  },
                ]}
              >
                {frame.minimalSymbol}
              </Text>
              <Text
                style={[
                  styles.minimalBase,
                  { color: theme.foliageHex, fontFamily: MONO_FONT },
                ]}
              >
                /^\
              </Text>
            </View>
          </View>
        )}

        {mode === 'expanded' && (
          <View style={styles.expandedIsland}>
            <View style={styles.expandedTopBar}>
              <Text style={[styles.expandedTitle, { color: theme.starHex }]}>
                {frame.minimalSymbol} {design.name}
              </Text>
              <View style={styles.expandedStatusPill}>
                <Text style={[styles.expandedStatusText, { color: theme.accentHex }]}>
                  {prefs.twinklingEnabled ? 'TWINKLE' : 'STATIC'}
                  {prefs.snowfallEnabled ? ' · SNOW' : ''}
                </Text>
              </View>
            </View>

            <View style={styles.expandedTreeArea}>
              <AsciiTreeView
                lines={frame.lines}
                theme={theme}
                fontSize={13}
                lineHeight={16}
                glow
              />
            </View>

            <View style={styles.expandedBottom}>
              <Text style={[styles.expandedSubtitle, { color: theme.snowHex }]}>
                {prefs.subtitle}
              </Text>
            </View>
          </View>
        )}

        {mode === 'lockscreen' && (
          <View
            style={[
              styles.lockScreenCard,
              {
                backgroundColor: theme.backgroundHex,
                borderColor: `${theme.accentHex}44`,
              },
            ]}
          >
            <View style={styles.lockTreeCol}>
              <AsciiTreeView
                lines={frame.lines}
                theme={theme}
                fontSize={11}
                lineHeight={13}
                glow
              />
            </View>
            <View style={styles.lockInfoCol}>
              <Text style={[styles.lockLabel, { color: theme.accentHex }]}>
                LIVE ACTIVITY
              </Text>
              <Text style={styles.lockTitle}>{design.name}</Text>
              <Text style={[styles.lockSubtitle, { color: theme.snowHex }]}>
                {prefs.subtitle}
              </Text>
              <View style={styles.lockChips}>
                <Text style={[styles.lockChip, { color: theme.starHex }]}>
                  {prefs.twinklingEnabled ? '✦ Twinkling' : '• Static'}
                </Text>
                {prefs.snowfallEnabled && (
                  <Text style={[styles.lockChip, { color: theme.snowHex }]}>
                    ❄ Snowfall
                  </Text>
                )}
              </View>
            </View>
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  tabRow: {
    flexDirection: 'row',
    gap: 6,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    backgroundColor: 'rgba(255,255,255,0.03)',
    alignItems: 'center',
  },
  tabLabel: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '600',
  },
  stage: {
    minHeight: 170,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  compactPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#000000',
    borderRadius: 24,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minWidth: 178,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    gap: 14,
  },
  compactLeading: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactTrailing: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactMono: {
    fontSize: 12,
    fontWeight: '700',
  },
  cameraLens: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  minimalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  minimalPrimaryPill: {
    width: 108,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#000000',
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingRight: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  minimalBubble: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  minimalStar: {
    fontSize: 10,
    lineHeight: 11,
    fontWeight: '700',
  },
  minimalBase: {
    fontSize: 8,
    lineHeight: 9,
    fontWeight: '700',
  },
  expandedIsland: {
    width: '100%',
    maxWidth: 332,
    backgroundColor: '#000000',
    borderRadius: 36,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    gap: 8,
  },
  expandedTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  expandedTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  expandedStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 99,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  expandedStatusText: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  expandedTreeArea: {
    paddingVertical: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expandedBottom: {
    alignItems: 'center',
    paddingTop: 2,
  },
  expandedSubtitle: {
    fontSize: 11,
    fontWeight: '500',
    opacity: 0.9,
  },
  lockScreenCard: {
    width: '100%',
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  lockTreeCol: {
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockInfoCol: {
    flex: 1,
    gap: 4,
  },
  lockLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.9,
  },
  lockTitle: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '700',
  },
  lockSubtitle: {
    fontSize: 12,
    opacity: 0.85,
  },
  lockChips: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  lockChip: {
    fontSize: 11,
    fontWeight: '600',
  },
});
