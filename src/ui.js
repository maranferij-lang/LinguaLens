// Shared UI components. Motion follows src/motion.js.
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, BackHandler, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DUR, EASE, SPRING, travel } from './motion';
import { CAPS, F, R, type, useTheme } from './theme';

// A pressable element.
// Apple rule no. 1: respond to press-IN, not to the release. The moment a
// delay appears, it kills the feeling of direct action. The squeeze is subtle: 0.97, no less.
//
// IMPORTANT: it is the Pressable itself that is animated, not a View nested in it. The old version
// gave the style to the inner View, and it stayed inside the Pressable with no
// size, so any flex: 1 collapsed. This is exactly why the flashcard
// showed up as an empty rectangle.
const APressable = Animated.createAnimatedComponent(Pressable);

// The rest of the props (accessibilityLabel, accessibilityState, ...) go to the Pressable.
export function Press({ children, style, disabled, scaleTo = 0.97, hitSlop = 6, ...rest }) {
  const scale = useRef(new Animated.Value(1)).current;
  const press = (to, cfg) => Animated.spring(scale, { toValue: to, ...cfg }).start();

  // Press in is fast and sharp (the system heard), press out is a bit calmer.
  return (
    <APressable
      accessibilityRole="button"
      {...rest}
      disabled={disabled}
      hitSlop={hitSlop}
      onPressIn={() => press(scaleTo, SPRING.snappy)}
      onPressOut={() => press(1, SPRING.ui)}
      style={[style, { transform: [{ scale }] }, disabled && { opacity: 0.45 }]}
    >
      {children}
    </APressable>
  );
}

// A floating card: a large radius, a soft shadow, no borders
export function Glass({ children, style, flat, big }) {
  const { C, SHADOW, SHADOW_LG } = useTheme();
  return (
    <View
      style={[
        { backgroundColor: C.card, borderRadius: R.xl, padding: 16 },
        !flat && (big ? SHADOW_LG : SHADOW),
        style,
      ]}
    >
      {children}
    </View>
  );
}

// A colored pill badge: a soft background + saturated text
export function Pill({ text, color, soft, style, size = 13 }) {
  return (
    <View
      style={[
        {
          backgroundColor: soft,
          borderRadius: R.pill,
          paddingHorizontal: 10,
          paddingVertical: 4,
          alignSelf: 'flex-start',
        },
        style,
      ]}
    >
      <Text style={{ color, ...type(size, F.bold, { noLead: true }) }}>{text}</Text>
    </View>
  );
}

// Small letter-spaced caps: "WORD OF THE DAY", "ACCOUNT"
export function Caps({ children, style }) {
  const { C } = useTheme();
  return <Text style={[{ color: C.faint }, CAPS, style]}>{children}</Text>;
}

// The primary button
export function GradBtn({ title, onPress, disabled, busy, style, small }) {
  const { C, SHADOW } = useTheme();
  return (
    <Press onPress={onPress} disabled={disabled || busy} style={style} accessibilityLabel={title} accessibilityState={{ busy: !!busy, disabled: !!(disabled || busy) }}>
      <View
        style={[
          {
            backgroundColor: C.accent,
            borderRadius: R.lg,
            paddingVertical: small ? 11 : 16,
            alignItems: 'center',
          },
          SHADOW,
        ]}
      >
        {busy ? <ActivityIndicator color={C.onAccent} style={StyleSheet.absoluteFill} /> : null}
        <Text style={{ color: C.onAccent, textAlign: 'center', opacity: busy ? 0 : 1, ...type(small ? 15 : 17, F.extra, { noLead: true }) }}>
          {title}
        </Text>
      </View>
    </Press>
  );
}

// The secondary button
export function SecBtn({ title, onPress, style }) {
  const { C } = useTheme();
  return (
    <Press onPress={onPress} style={style}>
      <View
        style={[
          { backgroundColor: C.card2, borderRadius: R.lg, paddingVertical: 15, alignItems: 'center' },
        ]}
      >
        <Text style={{ color: C.text, ...type(16, F.bold, { noLead: true }) }}>{title}</Text>
      </View>
    </Press>
  );
}

// Element appearance.
// No overshoot: the element simply appeared, nobody threw it. The shift is small:
// 12 px is enough for the eye to read the direction. With reduced motion there is no shift.
export function FadeIn({ children, style, delay = 0, dy = 12 }) {
  const a = useRef(new Animated.Value(0)).current;
  const shift = travel(dy);

  useEffect(() => {
    Animated.timing(a, {
      toValue: 1,
      duration: DUR.panel,
      easing: EASE.out,
      delay,
      useNativeDriver: true,
    }).start();
  }, []);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: a,
          transform: shift
            ? [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [shift, 0] }) }]
            : [],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

// A progress strip (alignSelf: a parent with centered content used to squeeze it to zero).
// We scale along X instead of changing width: the transform goes
// to the GPU, while width recalculates the layout every time.
export function Bar({ progress, color, bg, height = 8, radius, duration = DUR.sheet }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, {
      toValue: Math.max(0, Math.min(1, progress || 0)),
      duration,
      easing: EASE.out,
      useNativeDriver: true,
    }).start();
  }, [progress]);

  const r = radius ?? height / 2;
  return (
    <View style={{ alignSelf: 'stretch', height, backgroundColor: bg, borderRadius: r, overflow: 'hidden' }}>
      <Animated.View
        style={{
          height,
          borderRadius: r,
          backgroundColor: color,
          width: '100%',
          transform: [{ scaleX: a }],
          // scale from the left edge, not from the center
          transformOrigin: 'left',
        }}
      />
    </View>
  );
}

// A panel from the bottom, over everything inside the app. Not a system Modal: iOS shows only one
// at a time, and the paywall that opened from under the scan result stayed invisible behind it.
export function Sheet({ visible, onClose, children, closeLabel }) {
  const { C } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [shown, setShown] = useState(visible);
  const last = useRef(children);
  if (visible) last.current = children; // keep the content while the panel is leaving
  const a = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) setShown(true);
    Animated.timing(a, {
      toValue: visible ? 1 : 0,
      duration: visible ? DUR.sheet : DUR.exit,
      easing: EASE.drawer,
      useNativeDriver: true,
    }).start(({ finished }) => finished && !visible && setShown(false));
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => (onClose(), true));
    return () => back.remove();
  }, [visible, onClose]);

  if (!visible && !shown) return null;
  return (
    // While the panel is leaving it still takes the touches: the second tap of a double tap
    // must not reach the shutter or the tab bar behind it
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <View style={StyleSheet.absoluteFill} pointerEvents={visible ? 'auto' : 'none'}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.4)', opacity: a }]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityRole="button" accessibilityLabel={closeLabel} />
        </Animated.View>
        <Animated.View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            maxHeight: height - insets.top - 24,
            backgroundColor: C.sheet,
            borderTopLeftRadius: R.xl,
            borderTopRightRadius: R.xl,
            transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [travel(height * 0.6), 0] }) }],
            opacity: travel(1) ? 1 : a,
          }}
        >
          <View style={{ width: 36, height: 5, borderRadius: 3, backgroundColor: C.card3, alignSelf: 'center', marginTop: 10 }} />
          <ScrollView bounces={false} contentContainerStyle={{ padding: 24, paddingTop: 14, paddingBottom: Math.max(insets.bottom, 12) + 12 }}>
            {last.current}
          </ScrollView>
        </Animated.View>
      </View>
    </View>
  );
}
