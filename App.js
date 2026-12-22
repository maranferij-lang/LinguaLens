import { Nunito_500Medium } from '@expo-google-fonts/nunito/500Medium';
import { Nunito_600SemiBold } from '@expo-google-fonts/nunito/600SemiBold';
import { Nunito_700Bold } from '@expo-google-fonts/nunito/700Bold';
import { Nunito_800ExtraBold } from '@expo-google-fonts/nunito/800ExtraBold';
import { useFonts } from 'expo-font';
import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AchievementToast from './src/AchievementToast';
import AuthScreen from './src/AuthScreen';
import { Material, MaterialEdge, useTabBarPadding } from './src/Chrome';
import ConsentSheet from './src/ConsentSheet';
import DictionaryScreen from './src/DictionaryScreen';
import FlashcardsScreen from './src/FlashcardsScreen';
import { MascotBob } from './src/Mascot';
import OnboardingScreen from './src/OnboardingScreen';
import PaywallScreen from './src/PaywallScreen';
import ProfileScreen from './src/ProfileScreen';
import ResultSheet from './src/ResultSheet';
import ScannerScreen from './src/ScannerScreen';
import SettingsScreen from './src/SettingsScreen';
import { AI_PROVIDER } from './src/config';
import { IcBook, IcCards, IcScan, IcSliders, IcUser } from './src/icons';
import { SPRING } from './src/motion';
import { F, THEMES, ThemeProvider, resolveThemeKey } from './src/theme';
import { track } from './src/track';
import { FadeIn } from './src/ui';
import { useLingua } from './src/useLingua';

// The scanner is in the center because it is the main action and the most convenient spot
// for the thumb; profile is far left, settings is far right.
const TABS = [
  { key: 'profile', Icon: IcUser, label: 'tabProfile' },
  { key: 'dict', Icon: IcBook, label: 'tabDict' },
  { key: 'scan', Icon: IcScan, label: 'tabScan' },
  { key: 'cards', Icon: IcCards, label: 'tabLearn' },
  { key: 'settings', Icon: IcSliders, label: 'tabSettings' },
];

export default function App() {
  const systemScheme = useColorScheme();
  const insets = useSafeAreaInsets();
  const barPadding = useTabBarPadding();
  // With an error the app continues in the system font instead of loading forever
  const [fontsLoaded, fontError] = useFonts({ Nunito_500Medium, Nunito_600SemiBold, Nunito_700Bold, Nunito_800ExtraBold });

  const [tab, setTab] = useState('scan');
  const [screen, setScreen] = useState(null); // null | 'auth' | 'intro'
  const [askConsent, setAskConsent] = useState(false);
  const openTab = (key) => {
    setScreen(null);
    setTab(key);
  };
  const app = useLingua({ openTab });
  const { t, scan, settings } = app;

  const theme = THEMES[resolveThemeKey(settings.theme, systemScheme)];
  const C = theme.C;
  const s = useMemo(() => makeStyles(C), [C]);

  useEffect(() => {
    if (app.toast) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, [app.toast]);

  function switchTab(key) {
    if (key !== tab) Haptics.selectionAsync();
    setTab(key);
  }

  // Before the shot: first the consent to send photos, then the daily limit
  function guard() {
    // The consent names the company: if it changes in a later version, the question is asked again
    if (settings.aiConsent !== AI_PROVIDER) {
      setAskConsent(true);
      return false;
    }
    return app.guardScan();
  }

  async function onShot(shot) {
    const ok = await app.recognize(shot);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType[ok ? 'Success' : 'Error']);
  }

  const page = (children) => (
    <ThemeProvider value={theme}>
      <View style={s.root}>
        <StatusBar style={theme.isDark ? 'light' : 'dark'} />
        {children}
      </View>
    </ThemeProvider>
  );

  if (!app.ready || (!fontsLoaded && !fontError)) {
    return page(
      <View style={s.loader}>
        <MascotBob pose="wave" size={150} />
        <ActivityIndicator color={C.accent} size="small" style={{ marginTop: 14 }} />
      </View>
    );
  }

  if (!app.onboarded || screen === 'intro') {
    return page(
      <OnboardingScreen
        langs={settings}
        replay={app.onboarded}
        onDone={async (result) => {
          if (app.onboarded) return setScreen(null);
          await app.finishOnboarding(result);
          setTab('scan');
        }}
      />
    );
  }

  if (screen === 'auth') {
    return page(
      <AuthScreen
        t={t}
        onDone={(user, isNew) => {
          setScreen(null);
          if (user) app.enterAccount(user, isNew);
        }}
      />
    );
  }

  const openAuth = () => setScreen('auth');
  const openPro = () => app.openPaywall('info');

  return page(
    <>
      <View style={{ flex: 1, paddingTop: tab === 'scan' ? 0 : insets.top }}>
        {tab === 'scan' ? (
          <ScannerScreen
            busy={scan.busy}
            error={scan.error}
            onError={(error) => app.setScan((x) => ({ ...x, error }))}
            onGuard={guard}
            onShot={onShot}
            scansLeft={app.scansLeft}
            active={!scan.result && !app.paywall}
            t={t}
          />
        ) : (
          <FadeIn key={tab} style={{ flex: 1 }} dy={10}>
            {tab === 'dict' ? (
              <DictionaryScreen words={app.words} onDelete={app.deleteWord} onScan={() => switchTab('scan')} t={t} />
            ) : null}
            {tab === 'cards' ? (
              <FlashcardsScreen
                words={app.words}
                due={app.due}
                onReview={app.reviewWord}
                onQuizDone={app.quizDone}
                wordOfDay={app.todayWord}
                wodFailed={!app.wod.loading}
                onRetryWod={app.refreshWod}
                wodSaved={app.wodSaved}
                onSaveWod={async () => {
                  if (await app.saveWordOfDay()) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                }}
                onOpenPro={openPro}
                pro={app.pro}
                t={t}
              />
            ) : null}
            {tab === 'profile' ? (
              <ProfileScreen
                words={app.words}
                activity={app.activity}
                stats={app.stats}
                streak={app.streak}
                achievements={app.achievements}
                now={app.now}
                user={app.user}
                onUpdateUser={app.updateUser}
                onSignIn={openAuth}
                t={t}
              />
            ) : null}
            {tab === 'settings' ? (
              <SettingsScreen app={app} onOpenAuth={openAuth} onReplayOnb={() => setScreen('intro')} />
            ) : null}
          </FadeIn>
        )}
      </View>

      {/* Tab bar is a translucent material, content slides under it */}
      <Material style={[s.tabbar, { paddingBottom: barPadding }]}>
        <MaterialEdge />
        {TABS.map((tb) => (
          <TabButton
            key={tb.key}
            tb={tb}
            active={tab === tb.key}
            badge={tb.key === 'cards' ? app.due.length : 0}
            onPress={() => switchTab(tb.key)}
            C={C}
            s={s}
            t={t}
          />
        ))}
      </Material>

      {/* The order matters: the paywall can open from under the scan result */}
      <ConsentSheet
        visible={askConsent}
        onAgree={() => {
          app.saveSettings({ aiConsent: AI_PROVIDER });
          setAskConsent(false);
        }}
        onClose={() => {
          track('ai_no');
          setAskConsent(false);
        }}
        t={t}
      />
      <ResultSheet
        result={scan.result}
        saved={scan.saved}
        onSave={app.saveScan}
        onClose={app.closeScan}
        onScanAgain={() => {
          app.closeScan();
          setTab('scan'); // the result may have opened over another tab
        }}
        t={t}
      />
      {app.paywall ? (
        <View style={StyleSheet.absoluteFill}>
          <PaywallScreen reason={app.paywall} onClose={app.closePaywall} onBuy={app.buy} onRestore={app.restore} t={t} />
        </View>
      ) : null}
      <AchievementToast achievement={app.toast} onHide={() => app.setToast(null)} t={t} />
    </>
  );
}

// Tab bar button.
// Switching tabs is an action done dozens of times a day, so the motion here is
// minimal and fast: the "pill" fades in, the icon grows slightly.
// No overshoot, otherwise the screen bounces on every tap.
function TabButton({ tb, active, badge, onPress, C, s, t }) {
  const a = useRef(new Animated.Value(active ? 1 : 0)).current;
  const press = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.spring(a, { toValue: active ? 1 : 0, ...SPRING.snappy }).start();
  }, [active]);

  const scale = Animated.multiply(
    a.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }),
    press
  );

  return (
    <Pressable
      style={s.tabBtn}
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={badge ? `${t(tb.label)}, ${badge}` : t(tb.label)}
      // respond to the press, not to the release
      onPressIn={() => Animated.spring(press, { toValue: 0.92, ...SPRING.snappy }).start()}
      onPressOut={() => Animated.spring(press, { toValue: 1, ...SPRING.ui }).start()}
    >
      <Animated.View style={[s.tabIconWrap, { transform: [{ scale }] }]}>
        <Animated.View
          style={[
            s.tabPill,
            {
              backgroundColor: C.accentSoft,
              opacity: a,
              // the pill does not appear from nothing: it starts from 0.85
              transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }],
            },
          ]}
        />
        <tb.Icon size={24} color={active ? C.accent : C.dim} />
        {badge > 0 ? (
          <View style={s.badge}>
            <Text style={s.badgeText}>{badge > 99 ? '99+' : badge}</Text>
          </View>
        ) : null}
      </Animated.View>
      <Animated.Text
        style={[
          s.tabLabel,
          active && { color: C.accent },
          { opacity: a.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) },
        ]}
        numberOfLines={1}
      >
        {t(tb.label)}
      </Animated.Text>
    </Pressable>
  );
}

const makeStyles = (C) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: C.bg },
    loader: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
    tabbar: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      flexDirection: 'row',
      paddingTop: 7,
      overflow: 'hidden',
    },
    tabBtn: { flex: 1, alignItems: 'center', gap: 3, paddingHorizontal: 2 },
    tabIconWrap: { paddingHorizontal: 14, paddingVertical: 5, alignItems: 'center', justifyContent: 'center' },
    tabPill: { ...StyleSheet.absoluteFillObject, borderRadius: 999 },
    tabLabel: { color: C.dim, fontSize: 10, letterSpacing: 0.19, fontFamily: F.bold },
    badge: {
      position: 'absolute',
      top: -4,
      right: 2,
      backgroundColor: C.red,
      borderRadius: 9,
      minWidth: 18,
      height: 18,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 4,
    },
    badgeText: { color: '#fff', fontSize: 10, letterSpacing: 0.2, fontFamily: F.extra },
  });
