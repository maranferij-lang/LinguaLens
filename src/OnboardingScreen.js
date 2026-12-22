// First launch: languages → three pictures → permission for the daily word
import { useMemo, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LangPicker from './LangPicker';
import { LogoRow } from './Logo';
import { MascotBob } from './Mascot';
import { makeT } from './i18n';
import { changeLangs } from './langs.js';
import { F, useTheme } from './theme';
import { track } from './track';
import { FadeIn, GradBtn } from './ui';

const SLIDES = [
  { img: require('../assets/onb-1.jpg'), title: 'ob1t', desc: 'ob1d' },
  { img: require('../assets/onb-2.jpg'), title: 'ob2t', desc: 'ob2d' },
  { img: require('../assets/onb-3.jpg'), title: 'ob3t', desc: 'ob3d' },
];

// replay: opened from settings. Then nothing is asked and nothing is changed.
export default function OnboardingScreen({ langs: initial, replay, onDone }) {
  const { C } = useTheme();
  const s = useMemo(() => makeStyles(C), [C]);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const [step, setStep] = useState(replay ? 'slides' : 'langs');
  const [langs, setLangs] = useState({ targetLang: initial.targetLang, nativeLang: initial.nativeLang });
  const [page, setPage] = useState(0);
  const [slideH, setSlideH] = useState(0);
  const [busy, setBusy] = useState(false);
  const listRef = useRef(null);
  const t = useMemo(() => makeT(langs.nativeLang), [langs.nativeLang]);

  const edges = { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 12) + 12 };

  function afterSlides() {
    if (replay) onDone();
    else setStep('push');
  }
  function next() {
    if (page + 1 < SLIDES.length) listRef.current?.scrollTo({ x: width * (page + 1), animated: true });
    else afterSlides();
  }

  if (step === 'langs') {
    return (
      <View style={[s.root, edges]}>
        <ScrollView contentContainerStyle={{ padding: 24, flexGrow: 1, justifyContent: 'center' }}>
          <View style={{ alignItems: 'center' }}>
            <MascotBob pose="wave" size={120} />
            <Text style={s.title} accessibilityRole="header">{t('obLangTitle')}</Text>
          </View>
          <LangPicker
            label={t('obLearn')}
            value={langs.targetLang}
            onChange={(targetLang) => setLangs((l) => changeLangs(l, { targetLang }))}
          />
          <LangPicker
            label={t('obNative')}
            value={langs.nativeLang}
            onChange={(nativeLang) => setLangs((l) => changeLangs(l, { nativeLang }))}
          />
        </ScrollView>
        <View style={s.bottom}>
          <GradBtn title={t('next')} onPress={() => { track('langs_ok'); setStep('slides'); }} />
        </View>
      </View>
    );
  }

  // At the end, when it is already clear what the notifications are for.
  // The system question follows, so there is one button and it does not promise anything.
  if (step === 'push') {
    const done = async (push) => {
      setBusy(true);
      await onDone({ langs, push });
    };
    return (
      <View style={[s.root, edges]}>
        <FadeIn style={s.center}>
          <MascotBob pose="encourage" size={180} />
          <Text style={s.title} accessibilityRole="header">{t('notifTitle')}</Text>
          <Text style={s.desc}>{t('notifText')}</Text>
        </FadeIn>
        <View style={s.bottom}>
          <GradBtn title={t('next')} onPress={() => done(true)} busy={busy} />
        </View>
      </View>
    );
  }

  const img = Math.min(250, height * 0.32);
  return (
    <View style={[s.root, edges]}>
      <View style={s.topRow}>
        <LogoRow size={28} />
        <Pressable hitSlop={14} onPress={afterSlides} accessibilityRole="button">
          <Text style={s.skipText}>{t('obSkip')}</Text>
        </Pressable>
      </View>

      <ScrollView
        ref={listRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        style={{ flex: 1 }}
        onLayout={(e) => setSlideH(e.nativeEvent.layout.height)}
        scrollEventThrottle={32}
        onScroll={(e) => setPage(Math.min(SLIDES.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / width))))}
      >
        {SLIDES.map((item) => (
          <View key={item.title} style={[s.slide, { width, height: slideH }]}>
            <Image source={item.img} style={[s.img, { width: img, height: img }]} />
            <Text style={s.title} accessibilityRole="header">{t(item.title)}</Text>
            <Text style={s.desc}>{t(item.desc)}</Text>
          </View>
        ))}
      </ScrollView>

      <View style={s.dots}>
        {SLIDES.map((it, i) => (
          <View key={it.title} style={[s.dot, i === page && s.dotActive]} />
        ))}
      </View>
      <View style={s.bottom}>
        <GradBtn title={t(page + 1 < SLIDES.length ? 'next' : 'obStart')} onPress={next} />
      </View>
    </View>
  );
}

const makeStyles = (C) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: C.bg },
    topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 },
    skipText: { color: C.dim, fontSize: 15, fontFamily: F.semi },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
    slide: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
    img: { borderRadius: 32, marginBottom: 24 },
    title: { color: C.text, fontSize: 26, letterSpacing: -0.36, fontFamily: F.extra, textAlign: 'center', marginTop: 8 },
    desc: { color: C.dim, fontSize: 15, fontFamily: F.reg, textAlign: 'center', marginTop: 10, lineHeight: 23, maxWidth: 320 },
    dots: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
    dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.card3 },
    dotActive: { backgroundColor: C.accent, width: 22 },
    bottom: { paddingHorizontal: 24, paddingTop: 20 },
  });
