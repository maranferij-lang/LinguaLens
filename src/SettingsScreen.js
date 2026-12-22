// Settings: subscription, account, languages, word of the day, theme, about, data
import * as Haptics from 'expo-haptics';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useTabInset } from './Chrome';
import LangPicker from './LangPicker';
import { LogoRow } from './Logo';
import { Mascot } from './Mascot';
import { PCrown } from './ProIcons';
import { checkServer } from './api';
import { APP_VERSION, SERVER_URL } from './config';
import { IcChevron } from './icons';
import { openLegal, openUrl } from './links';
import { manageSubscription } from './purchases';
import { F, R, THEME_DEFS, type, useTheme } from './theme';
import { FadeIn, Glass, Press } from './ui';

const HOURS = [8, 10, 12, 18, 20];
const THEME_KEYS = { system: 'themeAuto', light: 'themeLight', dark: 'themeDark' };

export default function SettingsScreen({ app, onReplayOnb, onOpenAuth }) {
  const { t, settings, user, sub, pro, words } = app;
  const { C } = useTheme();
  const s = useMemo(() => makeStyles(C), [C]);
  const tab = useTabInset();
  const [deleting, setDeleting] = useState(false);

  const ask = (title, text, action, onPress) =>
    Alert.alert(title, text, [
      { text: t('cancel'), style: 'cancel' },
      { text: action, style: 'destructive', onPress },
    ]);

  function confirmDelete() {
    ask(t('deleteTitle'), t('deleteMsg') + (pro ? '\n\n' + t('deleteSub') : ''), t('delete'), async () => {
      setDeleting(true);
      try {
        await app.deleteAccount();
        Alert.alert(t('deleteDone'));
      } catch (e) {
        // a session that ended meanwhile has its own message
        if (e.code !== 'UNAUTHORIZED') Alert.alert(t('deleteFailed'));
      }
      setDeleting(false);
    });
  }

  const clearText = app.copyInAccount
    ? t('clearPhone')
    : t('clearMsg', { n: words.length }) + (user ? ' ' + t('clearEverywhere') : '');
  const syncText = { off: 'notSynced', ok: 'synced', failed: 'syncFailed' }[app.syncState];

  return (
    <ScrollView style={s.root} contentContainerStyle={{ padding: 20, paddingBottom: tab + 24 }} showsVerticalScrollIndicator={false}>
      <Text style={s.title} accessibilityRole="header">{t('setTitle')}</Text>

      <FadeIn>
        {/* Without Pro this opens the paywall, with Pro the subscription management of Apple */}
        <Press
          style={[s.proCard, pro && { backgroundColor: C.accentSoft }]}
          onPress={() => (pro ? manageSubscription((u) => openUrl(u, t)) : app.openPaywall('info'))}
        >
          <View style={s.proIconWrap}>
            <PCrown size={22} color={C.onAccent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.proTitle}>{t(pro ? (sub.trial ? 'proTrial' : 'proActive') : 'getPro')}</Text>
            <Text style={s.proHint}>
              {pro ? t('proUntil', { d: new Date(sub.until).toLocaleDateString(t.lang) }) : t('getProHint')}
            </Text>
          </View>
          <Go C={C} />
        </Press>

        <Text style={s.sectionLabel}>{t('account')}</Text>
        <Glass style={{ padding: 0, overflow: 'hidden' }}>
          {user ? (
            <>
              <View style={s.accountRow}>
                <Mascot pose={user.avatar || 'wave'} size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={s.accountName}>{user.name}</Text>
                  <Text style={s.accountEmail} numberOfLines={1}>{user.email}</Text>
                </View>
              </View>
              <View style={s.sep} />
              <Row s={s} C={C} title={t('logout')} onPress={() => ask(t('logoutTitle'), t('logoutMsg'), t('logout'), app.leaveAccount)} />
              <View style={s.sep} />
              <Row s={s} C={C} title={t('deleteAccount')} color={C.red} onPress={confirmDelete} busy={deleting} />
            </>
          ) : (
            <Pressable style={s.accountRow} onPress={onOpenAuth} accessibilityRole="button">
              <Mascot pose="wave" size={44} />
              <View style={{ flex: 1 }}>
                <Text style={s.accountName}>{t('signIn')}</Text>
                <Text style={s.accountEmail}>{t('signInHint')}</Text>
              </View>
              <Go C={C} />
            </Pressable>
          )}
        </Glass>

        <LangPicker label={t('learnLang')} hint={t('learnLangHint')} value={settings.targetLang} onChange={(targetLang) => app.setLanguage({ targetLang })} />
        <LangPicker label={t('myLang')} hint={t('myLangHint')} value={settings.nativeLang} onChange={(nativeLang) => app.setLanguage({ nativeLang })} />

        <Text style={s.sectionLabel}>{t('wordOfDay')}</Text>
        <Glass>
          <View style={s.switchRow}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={s.switchTitle}>{t('dailyPush')}</Text>
              <Text style={s.dimText}>{t('dailyPushHint')}</Text>
            </View>
            <Switch
              value={app.pushOn}
              onValueChange={app.setPush}
              trackColor={{ false: C.card3, true: C.accent }}
              thumbColor="#fff"
              accessibilityLabel={t('dailyPush')}
            />
          </View>

          {app.pushOn ? (
            <>
              <View style={s.sepInner} />
              <Text style={s.dimText}>{t('pushTime')}</Text>
              <View style={s.hourRow}>
                {HOURS.map((h) => {
                  const active = settings.wodHour === h;
                  return (
                    <Pressable
                      key={h}
                      style={[s.hourChip, active && s.hourChipActive]}
                      onPress={() => {
                        Haptics.selectionAsync();
                        app.setPushHour(h);
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                    >
                      <Text style={[s.hourText, active && { color: C.onAccent, fontFamily: F.extra }]}>
                        {String(h).padStart(2, '0')}:00
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}
        </Glass>

        <Text style={s.sectionLabel}>{t('themeLabel')}</Text>
        <View style={s.themeRow}>
          {[{ key: 'system' }, ...THEME_DEFS].map((th) => {
            const active = settings.theme === th.key;
            const isAuto = th.key === 'system';
            return (
              <Pressable
                key={th.key}
                style={s.themeCell}
                onPress={() => {
                  Haptics.selectionAsync();
                  app.saveSettings({ theme: th.key });
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <View
                  style={[
                    s.swatch,
                    { backgroundColor: isAuto ? '#FAF8F4' : th.swatch },
                    { borderColor: active ? C.accent : C.sep },
                  ]}
                >
                  {/* "Auto": half of the tile is dark, light and darkness together */}
                  {isAuto ? <View style={s.swatchHalf} /> : null}
                  <View style={[s.swatchDot, { backgroundColor: isAuto ? '#5B4FD6' : th.accent }]} />
                </View>
                <Text style={[s.themeName, active && { color: C.text, fontFamily: F.bold }]} numberOfLines={1}>
                  {t(THEME_KEYS[th.key])}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={s.sectionLabel}>{t('data')}</Text>
        <Glass style={{ padding: 0, overflow: 'hidden' }}>
          <View style={{ padding: 14 }}>
            <Text style={s.switchTitle}>{t('inDict', { n: words.length })}</Text>
            <Text style={s.dimText}>{t(syncText)}</Text>
          </View>
          <View style={s.sep} />
          <View style={[s.switchRow, { padding: 14 }]}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={s.switchTitle}>{t('analytics')}</Text>
              <Text style={s.dimText}>{t('analyticsHint')}</Text>
            </View>
            <Switch
              value={settings.analytics}
              onValueChange={app.setAnalytics}
              trackColor={{ false: C.card3, true: C.accent }}
              thumbColor="#fff"
              accessibilityLabel={t('analytics')}
            />
          </View>
          {/* App Store Guideline 5.1.1(ii): a consent can be taken back. The next shot asks again. */}
          {settings.aiConsent ? (
            <>
              <View style={s.sep} />
              <Row s={s} C={C} title={t('aiRevoke')} onPress={() => app.saveSettings({ aiConsent: '' })} />
            </>
          ) : null}
          {words.length ? (
            <>
              <View style={s.sep} />
              <Row
                s={s}
                C={C}
                title={t('clearDict')}
                color={C.red}
                onPress={() => ask(t('clearTitle'), clearText, t('clear'), app.clearAll)}
              />
            </>
          ) : null}
        </Glass>

        <Text style={s.sectionLabel}>{t('about')}</Text>
        <Glass style={{ padding: 0, overflow: 'hidden' }}>
          <Row s={s} C={C} title={t('support')} onPress={() => openLegal('support', t)} right={<Go C={C} />} />
          <View style={s.sep} />
          <Row s={s} C={C} title={t('privacy')} onPress={() => openLegal('privacy', t)} right={<Go C={C} />} />
          <View style={s.sep} />
          <Row s={s} C={C} title={t('terms')} onPress={() => openLegal('terms', t)} right={<Go C={C} />} />
          <View style={s.sep} />
          <Row s={s} C={C} title={t('replayOnb')} onPress={onReplayOnb} right={<Go C={C} />} />
        </Glass>

        {__DEV__ ? <Diagnostics s={s} C={C} t={t} /> : null}

        <View style={{ alignItems: 'center', marginTop: 26, gap: 4 }}>
          <LogoRow size={26} />
          <Text style={s.version}>v{APP_VERSION}</Text>
        </View>
      </FadeIn>
    </ScrollView>
  );
}

// Outside of the screen: a component created during a render is a new one every time,
// so its button would be rebuilt under the finger and under the VoiceOver cursor
const Go = ({ C }) => (
  <View style={{ transform: [{ rotate: '-90deg' }] }}>
    <IcChevron color={C.faint} />
  </View>
);
const Row = ({ title, onPress, color, busy, right, s, C }) => (
  <Pressable style={s.linkRow} onPress={onPress} disabled={busy} accessibilityRole="button">
    <Text style={[s.linkText, { flex: 1 }, color && { color }]}>{title}</Text>
    {busy ? <ActivityIndicator color={C.dim} /> : right}
  </Pressable>
);

// Development builds only: is the local server reachable from the phone
function Diagnostics({ s, C, t }) {
  const [status, setStatus] = useState(null);
  return (
    <Glass style={{ marginTop: 20 }}>
      <Text style={s.dimText}>{SERVER_URL || '-'}</Text>
      <Press style={s.checkBtn} onPress={async () => { setStatus('…'); const r = await checkServer(); setStatus(r.ok ? `OK · ${r.provider}` : 'offline'); }}>
        <Text style={{ color: C.onAccent, fontSize: 15, fontFamily: F.bold }}>{t('checkConn')}</Text>
      </Press>
      {status ? <Text style={[s.dimText, { marginTop: 8 }]}>{status}</Text> : null}
    </Glass>
  );
}

const makeStyles = (C) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: C.bg },
    title: { color: C.text, fontSize: 32, fontFamily: F.extra, marginBottom: 14 },
    sectionLabel: {
      color: C.faint,
      fontSize: 12,
      fontFamily: F.extra,
      textTransform: 'uppercase',
      letterSpacing: 1,
      marginBottom: 8,
      marginTop: 20,
      marginLeft: 4,
    },
    dimText: { color: C.dim, fontSize: 13, lineHeight: 19, fontFamily: F.reg },

    proCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 13,
      backgroundColor: C.card,
      borderRadius: R.lg,
      padding: 15,
    },
    proIconWrap: {
      width: 40,
      height: 40,
      borderRadius: 13,
      backgroundColor: C.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    proTitle: { color: C.text, ...type(16, F.bold, { noLead: true }) },
    proHint: { color: C.dim, ...type(13, F.reg, { noLead: true }), marginTop: 2 },
    accountRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
    accountName: { color: C.text, fontSize: 16, letterSpacing: -0.1, fontFamily: F.bold },
    accountEmail: { color: C.dim, fontSize: 13, fontFamily: F.reg, marginTop: 2 },
    sep: { height: StyleSheet.hairlineWidth, backgroundColor: C.sep, marginLeft: 14 },
    sepInner: { height: StyleSheet.hairlineWidth, backgroundColor: C.sep, marginVertical: 14 },
    linkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 14 },
    linkText: { color: C.text, fontSize: 16, fontFamily: F.semi },

    switchRow: { flexDirection: 'row', alignItems: 'center' },
    switchTitle: { color: C.text, fontSize: 16, letterSpacing: -0.1, fontFamily: F.bold, marginBottom: 3 },
    hourRow: { flexDirection: 'row', gap: 7, marginTop: 10, flexWrap: 'wrap' },
    hourChip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: R.pill,
      backgroundColor: C.card2,
    },
    hourChipActive: { backgroundColor: C.accent },
    hourText: { color: C.dim, fontSize: 13, fontFamily: F.bold },

    themeRow: { flexDirection: 'row', gap: 10 },
    themeCell: { flex: 1, alignItems: 'center', gap: 8 },
    swatch: {
      width: '100%',
      aspectRatio: 1.35,
      borderRadius: R.lg,
      borderWidth: 2.5,
      borderColor: 'transparent',
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    swatchDot: { width: 26, height: 26, borderRadius: 13 },
    // the right half of the "auto" swatch is dark: light/darkness in one tile
    swatchHalf: {
      position: 'absolute',
      right: 0,
      top: 0,
      bottom: 0,
      width: '50%',
      backgroundColor: '#151412',
    },
    themeName: { color: C.dim, ...type(13, F.semi, { noLead: true }), textAlign: 'center' },

    checkBtn: { backgroundColor: C.accent, borderRadius: R.md, paddingVertical: 12, alignItems: 'center', marginTop: 12 },

    version: { color: C.faint, fontSize: 11, fontFamily: F.reg, marginTop: 2 },
  });
