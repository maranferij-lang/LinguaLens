// The camera. It only takes the picture: recognition, the result and the limits live in useLingua,
// so that leaving this tab in the middle does not lose the word.
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Linking, PanResponder, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTabInset } from './Chrome';
import { MascotBob } from './Mascot';
import { IcClose } from './icons';
import { EASE } from './motion';
import { F, R, useTheme } from './theme';
import { track } from './track';
import { FadeIn, GradBtn, Press } from './ui';

const ZOOM_PRESETS = [
  { label: '1×', value: 0 },
  { label: '2×', value: 0.12 },
];
const MAX_ZOOM = 0.6;

export default function ScannerScreen({ busy, error, onError, onGuard, onShot, scansLeft, active, t }) {
  const { C } = useTheme();
  const s = useMemo(() => makeStyles(C), [C]);
  const insets = useSafeAreaInsets();
  const tab = useTabInset();
  const { height } = useWindowDimensions();

  const cameraRef = useRef(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraReady, setCameraReady] = useState(false);
  const [shooting, setShooting] = useState(false);
  const [zoom, setZoom] = useState(0);
  const loading = busy || shooting;

  // Sweep beam: an even top-to-bottom pass. Linear fits here:
  // it reads as an instrument at work, not as "bringing the interface to life".
  const sweep = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!loading) return;
    const beam = Animated.loop(
      Animated.timing(sweep, { toValue: 1, duration: 1100, easing: EASE.linear, useNativeDriver: true })
    );
    const breath = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 700, useNativeDriver: true }),
      ])
    );
    beam.start();
    breath.start();
    return () => {
      beam.stop();
      breath.stop();
      sweep.setValue(0);
      pulse.setValue(0);
    };
  }, [loading]);

  const zoomRef = useRef(0);
  const pinchBase = useRef(null);
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: (e) => e.nativeEvent.touches.length === 2,
      onMoveShouldSetPanResponder: (e) => e.nativeEvent.touches.length === 2,
      onPanResponderMove: (e) => {
        const tch = e.nativeEvent.touches;
        if (tch.length !== 2) return;
        const d = Math.hypot(tch[0].pageX - tch[1].pageX, tch[0].pageY - tch[1].pageY);
        if (!pinchBase.current) {
          pinchBase.current = { d, z: zoomRef.current };
          return;
        }
        const z = Math.max(0, Math.min(MAX_ZOOM, pinchBase.current.z + (d / pinchBase.current.d - 1) * 0.35));
        zoomRef.current = z;
        setZoom(z);
      },
      onPanResponderRelease: () => (pinchBase.current = null),
      onPanResponderTerminate: () => (pinchBase.current = null),
    })
  ).current;

  function setZoomPreset(v) {
    zoomRef.current = v;
    setZoom(v);
    Haptics.selectionAsync();
  }

  async function shoot() {
    if (loading || !cameraReady || !onGuard()) return;
    onError('');
    setShooting(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    let shot = null;
    try {
      shot = await cameraRef.current.takePictureAsync({ quality: 0.8 });
    } catch (_) {
      onError(t('scanErrCamera'));
    }
    setShooting(false);
    if (shot?.uri) onShot(shot);
  }

  if (!permission) return <View style={s.center} />;

  if (!permission.granted) {
    const denied = !permission.canAskAgain;
    const ask = async () => {
      if (!(await requestPermission()).granted) track('camera_no');
    };
    return (
      <View style={[s.center, { paddingTop: insets.top, paddingBottom: tab }]}>
        <FadeIn style={{ alignSelf: 'stretch' }}>
          <View style={{ alignItems: 'center' }}>
            <MascotBob pose="wave" size={150} />
          </View>
          <Text style={s.permTitle}>{t('permTitle')}</Text>
          <Text style={s.permText}>{t(denied ? 'permDenied' : 'permText')}</Text>
          {/* iOS shows the system question only once, after a refusal the only way is Settings */}
          <GradBtn title={t(denied ? 'openSettings' : 'next')} onPress={denied ? () => Linking.openSettings() : ask} />
        </FadeIn>
      </View>
    );
  }

  const frameTop = insets.top + Math.max(76, height * 0.2);

  return (
    <View style={s.root}>
      <StatusBar style="light" />
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing="back"
        zoom={zoom}
        active={active}
        onCameraReady={() => setCameraReady(true)}
        onMountError={() => onError(t('scanErrCamera'))}
      />

      <View style={StyleSheet.absoluteFill} {...pan.panHandlers} />

      {/* Viewfinder: four corners + a beam that passes over the frame during recognition.
          The mascot does not appear here: a jumping character in the middle of the camera
          covers exactly the object the person is pointing at. */}
      <Animated.View
        pointerEvents="none"
        style={[s.frameWrap, { top: frameTop, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0.3] }) }]}
      >
        {[s.tl, s.tr, s.bl, s.br].map((pos, i) => (
          <View key={i} style={[s.corner, pos, loading && s.cornerActive]} />
        ))}
        {loading ? (
          <Animated.View
            style={[
              s.scanBeam,
              {
                transform: [{ translateY: sweep.interpolate({ inputRange: [0, 1], outputRange: [4, FRAME - 4] }) }],
                opacity: sweep.interpolate({ inputRange: [0, 0.1, 0.9, 1], outputRange: [0, 1, 1, 0] }),
              },
            ]}
          />
        ) : null}
      </Animated.View>

      <View pointerEvents="none" style={[s.hintWrap, { top: insets.top + 18 }]}>
        <Text style={s.hint} accessibilityLiveRegion="polite">{loading ? t('scanning') : t('hint')}</Text>
        {/* Shown only when there are really few: a constant counter over the camera is pressure */}
        {scansLeft <= 3 ? <Text style={s.scansLeft}>{t('scansLeftN', { n: scansLeft })}</Text> : null}
      </View>

      <View style={[s.controls, { bottom: tab + 14 }]} pointerEvents="box-none">
        {error ? (
          <FadeIn style={s.errorWrap}>
            <Text style={s.errorText} accessibilityRole="alert">{error}</Text>
            <Pressable onPress={() => onError('')} style={s.errorClose} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('close')}>
              <IcClose color="rgba(235,235,245,0.6)" />
            </Pressable>
          </FadeIn>
        ) : null}

        <View style={s.zoomRow}>
          {ZOOM_PRESETS.map((p) => {
            const on = Math.abs(zoom - p.value) < 0.015;
            return (
              <Pressable
                key={p.label}
                style={[s.zoomChip, on && s.zoomChipActive]}
                onPress={() => setZoomPreset(p.value)}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
              >
                <Text style={[s.zoomChipText, on && s.zoomChipTextActive]}>{p.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {/* Shutter like Apple Camera: a white ring + a white circle */}
        <Press onPress={shoot} disabled={loading || !cameraReady} accessibilityLabel={t('shutter')} accessibilityState={{ busy: loading }}>
          <View style={s.shutterRing}>
            <View style={s.shutter}>{loading ? <ActivityIndicator color="#000" /> : null}</View>
          </View>
        </Press>
      </View>
    </View>
  );
}

const FRAME = 240;

const makeStyles = (C) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: '#000' },
    center: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 30 },
    permTitle: { color: C.text, fontSize: 22, letterSpacing: -0.31, fontFamily: F.bold, marginTop: 14, marginBottom: 8, textAlign: 'center' },
    permText: { color: C.dim, fontSize: 15, fontFamily: F.reg, textAlign: 'center', marginBottom: 24, lineHeight: 21 },

    frameWrap: { position: 'absolute', alignSelf: 'center', width: FRAME, height: FRAME },
    corner: { position: 'absolute', width: 26, height: 26, borderColor: 'rgba(255,255,255,0.95)' },
    tl: { top: 0, left: 0, borderTopWidth: 2, borderLeftWidth: 2, borderTopLeftRadius: 6 },
    tr: { top: 0, right: 0, borderTopWidth: 2, borderRightWidth: 2, borderTopRightRadius: 6 },
    bl: { bottom: 0, left: 0, borderBottomWidth: 2, borderLeftWidth: 2, borderBottomLeftRadius: 6 },
    br: { bottom: 0, right: 0, borderBottomWidth: 2, borderRightWidth: 2, borderBottomRightRadius: 6 },
    // during a scan the corners fill with the accent: it is visible that the instrument is working
    cornerActive: { borderColor: '#9B8FFF' },
    scanBeam: {
      position: 'absolute',
      left: 10,
      right: 10,
      height: 2,
      borderRadius: 2,
      backgroundColor: '#9B8FFF',
      shadowColor: '#9B8FFF',
      shadowOpacity: 0.9,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 0 },
    },

    hintWrap: { position: 'absolute', left: 20, right: 20, alignItems: 'center' },
    hint: {
      color: '#fff',
      backgroundColor: 'rgba(0,0,0,0.5)',
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: R.lg,
      fontSize: 13,
      fontFamily: F.semi,
      textAlign: 'center',
      overflow: 'hidden',
    },
    scansLeft: {
      color: '#fff',
      fontSize: 12,
      fontFamily: F.semi,
      marginTop: 6,
      backgroundColor: 'rgba(0,0,0,0.35)',
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: R.lg,
      overflow: 'hidden',
    },

    controls: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: 14 },
    zoomRow: { flexDirection: 'row', gap: 2, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: R.pill, padding: 4 },
    zoomChip: { width: 40, height: 32, borderRadius: R.pill, alignItems: 'center', justifyContent: 'center' },
    zoomChipActive: { backgroundColor: 'rgba(255,255,255,0.22)' },
    zoomChipText: { color: 'rgba(255,255,255,0.65)', fontSize: 13, fontFamily: F.semi },
    zoomChipTextActive: { color: '#FFD60A' },
    shutterRing: { width: 78, height: 78, borderRadius: 39, borderWidth: 4, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
    shutter: { width: 62, height: 62, borderRadius: 31, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },

    errorWrap: { backgroundColor: 'rgba(28,28,30,0.97)', borderRadius: R.md, padding: 16, paddingRight: 40, maxWidth: '86%' },
    errorText: { color: '#fff', fontSize: 14, fontFamily: F.reg, textAlign: 'center', lineHeight: 20 },
    errorClose: { position: 'absolute', top: 10, right: 10, padding: 4 },
  });
