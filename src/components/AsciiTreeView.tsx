import React from 'react';
import { Platform, StyleSheet, Text, TextStyle, View } from 'react-native';

import { classifyTreeCharacter } from '../tree/generator';
import { ColorTheme } from '../tree/types';

interface AsciiTreeViewProps {
  lines: string[];
  theme: ColorTheme;
  fontSize?: number;
  lineHeight?: number;
  glow?: boolean;
}

const MONO_FONT = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

export const AsciiTreeView: React.FC<AsciiTreeViewProps> = ({
  lines,
  theme,
  fontSize = 20,
  lineHeight,
  glow = true,
}) => {
  const computedLineHeight = lineHeight ?? Math.round(fontSize * 1.28);

  const getCharStyle = (
    char: string,
    rowIdx: number,
    colIdx: number,
    lineLength: number
  ): TextStyle => {
    const role = classifyTreeCharacter(
      char,
      rowIdx,
      colIdx,
      lines.length,
      lineLength,
      lineLength >= 13
    );

    switch (role) {
      case 'star':
        return {
          color: theme.starHex,
          ...(glow
            ? {
                textShadowColor: theme.starHex,
                textShadowOffset: { width: 0, height: 0 },
                textShadowRadius: 10,
              }
            : {}),
        };
      case 'ornamentPrimary':
        return {
          color: theme.ornamentPrimaryHex,
          ...(glow
            ? {
                textShadowColor: theme.ornamentPrimaryHex,
                textShadowOffset: { width: 0, height: 0 },
                textShadowRadius: 7,
              }
            : {}),
        };
      case 'ornamentSecondary':
        return {
          color: theme.ornamentSecondaryHex,
          ...(glow
            ? {
                textShadowColor: theme.ornamentSecondaryHex,
                textShadowOffset: { width: 0, height: 0 },
                textShadowRadius: 7,
              }
            : {}),
        };
      case 'trunk':
        return {
          color: theme.trunkHex,
        };
      case 'snow':
        return {
          color: theme.snowHex,
          opacity: 0.85,
        };
      case 'foliage':
        return {
          color: theme.foliageHex,
          ...(glow
            ? {
                textShadowColor: `${theme.foliageHex}66`,
                textShadowOffset: { width: 0, height: 0 },
                textShadowRadius: 4,
              }
            : {}),
        };
      default:
        return {
          color: 'transparent',
        };
    }
  };

  return (
    <View style={styles.container} accessibilityRole="image" accessibilityLabel="ASCII Christmas Tree">
      {lines.map((line, rowIdx) => (
        <Text
          key={rowIdx}
          style={[
            styles.row,
            {
              fontSize,
              lineHeight: computedLineHeight,
              fontFamily: MONO_FONT,
            },
          ]}
          allowFontScaling={false}
        >
          {Array.from(line).map((ch, colIdx) => (
            <Text
              key={colIdx}
              style={getCharStyle(ch, rowIdx, colIdx, Array.from(line).length)}
            >
              {ch === ' ' ? '\u00A0' : ch}
            </Text>
          ))}
        </Text>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    fontWeight: '600',
    letterSpacing: 0.5,
    textAlign: 'left',
  },
});
