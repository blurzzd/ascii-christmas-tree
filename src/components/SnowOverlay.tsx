import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

interface SnowOverlayProps {
  enabled: boolean;
  color: string;
}

interface FlakeSpec {
  id: number;
  leftPercent: number;
  size: number;
  duration: number;
  delay: number;
  opacity: number;
}

const FLAKES: FlakeSpec[] = [
  { id: 0, leftPercent: 8, size: 4, duration: 5200, delay: 0, opacity: 0.55 },
  { id: 1, leftPercent: 19, size: 3, duration: 6400, delay: 900, opacity: 0.4 },
  { id: 2, leftPercent: 31, size: 5, duration: 5800, delay: 1700, opacity: 0.5 },
  { id: 3, leftPercent: 46, size: 3, duration: 7100, delay: 400, opacity: 0.35 },
  { id: 4, leftPercent: 62, size: 4, duration: 5600, delay: 1300, opacity: 0.5 },
  { id: 5, leftPercent: 77, size: 3, duration: 6600, delay: 2200, opacity: 0.45 },
  { id: 6, leftPercent: 89, size: 4, duration: 5900, delay: 600, opacity: 0.5 },
];

export const SnowOverlay: React.FC<SnowOverlayProps> = ({ enabled, color }) => {
  const animations = useMemo(() => FLAKES.map(() => new Animated.Value(0)), []);
  const runningRefs = useRef<Animated.CompositeAnimation[]>([]);

  useEffect(() => {
    runningRefs.current.forEach((anim) => anim.stop());
    runningRefs.current = [];

    if (!enabled) {
      animations.forEach((val) => val.setValue(0));
      return;
    }

    const loops = animations.map((val, idx) => {
      const flake = FLAKES[idx]!;
      val.setValue(0);
      const loop = Animated.loop(
        Animated.sequence([
          Animated.delay(flake.delay),
          Animated.timing(val, {
            toValue: 1,
            duration: flake.duration,
            easing: Easing.linear,
            useNativeDriver: true,
          }),
        ])
      );
      loop.start();
      return loop;
    });

    runningRefs.current = loops;

    return () => {
      loops.forEach((loop) => loop.stop());
    };
  }, [animations, enabled]);

  if (!enabled) {
    return null;
  }

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {FLAKES.map((flake, idx) => {
        const progress = animations[idx]!;
        const translateY = progress.interpolate({
          inputRange: [0, 1],
          outputRange: [-12, 240],
        });
        const translateX = progress.interpolate({
          inputRange: [0, 0.5, 1],
          outputRange: [-6, 8, -4],
        });
        const opacity = progress.interpolate({
          inputRange: [0, 0.15, 0.85, 1],
          outputRange: [0, flake.opacity, flake.opacity, 0],
        });

        return (
          <Animated.View
            key={flake.id}
            style={[
              styles.flake,
              {
                left: `${flake.leftPercent}%`,
                width: flake.size,
                height: flake.size,
                borderRadius: flake.size / 2,
                backgroundColor: color,
                opacity,
                transform: [{ translateY }, { translateX }],
              },
            ]}
          />
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  flake: {
    position: 'absolute',
    top: 0,
  },
});
