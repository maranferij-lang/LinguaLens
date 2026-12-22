// Paywall.
//
//   • The title speaks about the wall the person has just hit (scans / dictionary / languages).
//   • Prices, periods and the trial are what the App Store returned for this Apple ID.
//     Without an answer from the store there is nothing to buy, and the screen says so.
//   • The full price stands next to the button, the date of the first charge is exact.
//   • It can always be closed: a paywall that is hard to leave costs more in ratings than it earns.
import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MascotBob } from './Mascot';
import { PCrown } from './ProIcons';
import { DAY } from './dates.js';
import { IcCheck, IcClose } from './icons';
import { FREE, LANG_COUNT } from './limits.js';
import { openLegal } from './links';
import { loadPlans } from './purchases';
import { CAPS, F, R, type, useTheme } from './theme';
import { FadeIn, GradBtn, Press, SecBtn } from './ui';

// "Free / Pro". Numbers come from the same constants that enforce the limits.
const COMPARISON = [
  { id: 'scans', free: FREE.scansPerDay, pro: '∞' },
  { id: 'words', free: FREE.maxWords, pro: '∞' },
  { id: 'langs', free: FREE.languages, pro: LANG_COUNT },
  { id: 'wod', free: true, pro: true },
  { id: 'srs', free: true, pro: true },
  { id: 'speech', free: true, pro: true },
];

export default function PaywallScreen({ reason, onClose, onBuy, onRestore, t }) {
  const { C, SHADOW, SHADOW_LG, isDark } = useTheme();
  const s = useMemo(() => makeStyles(C), [C]);
  const insets = useSafeAreaInsets();
  const [plans, setPlans] = useState(null); // null = loading, [] = the store is unavailable
  const [picked, setPicked] = useState(null);
  const [busy, setBusy] = useState(null); // 'buy' | 'restore'
  const [notice, setNotice] = useState('');

  async function fetchPlans() {
    setPlans(null);
    const list = await loadPlans().catch(() => []);
    setPlans(list);
    setPicked(list[0]?.id || null);
  }
  useEffect(() => {
    fetchPlans();
    const back = BackHandler.addEventListener('hardwareBackPress', () => (onClose(), true));
    return () => back.remove();
  }, []);

  const head = {
    scans: [t('pwScansTitle'), t('pwScansText', { n: FREE.scansPerDay })],
    words: [t('pwWordsTitle'), t('pwWordsText', { n: FREE.maxWords })],
    langs: [t('pwLangsTitle'), t('pwLangsText', { n: LANG_COUNT })],
  }[reason] || [t('pwTitle'), t('pwText')];

  const plan = plans?.find((p) => p.id === picked);
  const terms = plan && {
    p: plan.price,
    period: t.lang === 'de' ? t(plan.labelKey) : t(plan.labelKey).toLowerCase(), // German nouns are capitalized
    d: new Date(Date.now() + plan.trialDays * DAY).toLocaleDateString(t.lang, { day: 'numeric', month: 'long' }),
  };

  async function run(kind, action) {
    if (busy) return;
    setBusy(kind);
    setNotice('');
    const result = await action();
    setBusy(null);
    if (result && result !== 'ok') setNotice(t(result));
    if (result === 'ok' || result === 'restored') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }

  const cell = (v, style, color) => (v === true ? <IcCheck size={16} color={color} /> : <Text style={style}>{v}</Text>);

  return (
    <View style={s.root} accessibilityViewIsModal>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Pressable style={[s.close, { top: insets.top + 10 }]} onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('close')}>
        <IcClose size={22} color={C.dim} />
      </Pressable>

      <ScrollView contentContainerStyle={[s.scroll, { paddingTop: insets.top + 16 }]} showsVerticalScrollIndicator={false}>
        <FadeIn style={{ alignItems: 'center' }}>
          <MascotBob pose="celebrate" size={110} />
          <View style={s.proBadge}>
            <PCrown size={17} color={C.onAccent} />
            <Text style={s.proBadgeText}>PRO</Text>
          </View>
          <Text style={s.title} accessibilityRole="header">{head[0]}</Text>
          <Text style={s.text}>{head[1]}</Text>
        </FadeIn>

        {/* Plans */}
        {plans === null ? (
          <View style={s.store}>
            <ActivityIndicator color={C.accent} />
          </View>
        ) : !plans.length ? (
          <View style={s.store}>
            <Text style={s.storeText}>{t('storeOff')}</Text>
            <SecBtn title={t('retry')} onPress={fetchPlans} style={{ alignSelf: 'stretch' }} />
          </View>
        ) : (
          <View style={{ gap: 10, marginTop: 22 }}>
            {plans.map((p) => {
              const active = picked === p.id;
              return (
                <Press
                  key={p.id}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setPicked(p.id);
                  }}
                  style={[s.plan, active && s.planActive, active && SHADOW]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                >
                  <View style={[s.radio, active && s.radioOn]}>
                    {active ? <IcCheck size={13} color={C.onAccent} /> : null}
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={s.planTop}>
                      <Text style={[s.planName, active && { color: C.text }]}>{t(p.labelKey)}</Text>
                      {p.trialDays ? (
                        <View style={s.bestTag}>
                          <Text style={s.bestTagText}>{t('trialDays', { n: p.trialDays })}</Text>
                        </View>
                      ) : null}
                    </View>
                    {p.perMonth ? <Text style={s.planPer}>{t('perMonth', { p: p.perMonth })}</Text> : null}
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[s.planPrice, active && { color: C.accent }]}>{p.price}</Text>
                    {p.save ? <Text style={s.saveText}>{t('save', { n: p.save })}</Text> : null}
                  </View>
                </Press>
              );
            })}
          </View>
        )}

        {/* Without the left column "what I have now" the right one means nothing */}
        <View style={s.table}>
          <View style={s.tableHead}>
            <View style={{ flex: 1 }} />
            <Text style={s.colFree}>{t('colFree')}</Text>
            <View style={s.colProWrap}>
              <Text style={s.colPro}>PRO</Text>
            </View>
          </View>
          {COMPARISON.map((row, i) => (
            <View key={row.id} style={[s.tableRow, i > 0 && s.tableRowLine]}>
              <Text style={s.rowLabel}>{t('cmp_' + row.id)}</Text>
              <View style={s.cellFree}>{cell(row.free, s.cellFreeText, C.dim)}</View>
              <View style={s.cellPro}>{cell(row.pro, s.cellProText, C.accent)}</View>
            </View>
          ))}
        </View>

        <Text style={s.small}>{t('cancelLegal')}{plan?.trialDays ? ' ' + t('trialRemind') : ''}</Text>
      </ScrollView>

      {/* The action is pressed to the bottom, under the thumb */}
      <View style={[s.footer, SHADOW_LG, { paddingBottom: Math.max(insets.bottom, 12) + 6 }]}>
        {notice ? <Text style={s.notice} accessibilityRole="alert">{notice}</Text> : null}
        {plan ? (
          <>
            <GradBtn title={t(plan.trialDays ? 'startTrial' : 'subscribe')} onPress={() => run('buy', () => onBuy(plan.id))} busy={busy === 'buy'} disabled={!!busy} />
            <Text style={s.legal}>{t(plan.trialDays ? 'trialLegal' : 'renewLegal', terms)}</Text>
          </>
        ) : null}
        <View style={s.legalRow}>
          <Pressable hitSlop={8} onPress={() => run('restore', onRestore)} disabled={!!busy} accessibilityRole="button">
            <Text style={[s.legalLink, busy === 'restore' && { opacity: 0.4 }]}>{t('restore')}</Text>
          </Pressable>
          {['terms', 'privacy'].map((p) => (
            <Pressable key={p} hitSlop={8} onPress={() => openLegal(p, t)} accessibilityRole="link">
              <Text style={s.legalLink}>{t(p)}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

const makeStyles = (C) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: C.bg },
    close: {
      position: 'absolute',
      right: 18,
      zIndex: 10,
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: C.card2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    scroll: { paddingHorizontal: 22, paddingBottom: 20 },

    proBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: C.accent,
      borderRadius: R.pill,
      paddingHorizontal: 13,
      paddingVertical: 6,
      marginTop: 4,
    },
    proBadgeText: { color: C.onAccent, ...CAPS, letterSpacing: 1.6 },

    title: { color: C.text, ...type(28, F.extra), textAlign: 'center', marginTop: 14 },
    text: {
      color: C.dim,
      ...type(15, F.reg),
      textAlign: 'center',
      marginTop: 8,
      maxWidth: 300,
    },

    table: {
      marginTop: 26,
      backgroundColor: C.card,
      borderRadius: R.lg,
      paddingHorizontal: 16,
      paddingVertical: 6,
    },
    tableHead: { flexDirection: 'row', alignItems: 'flex-end', paddingVertical: 10 },
    colFree: { width: 66, textAlign: 'center', color: C.faint, ...CAPS },
    colProWrap: {
      width: 66,
      alignItems: 'center',
      backgroundColor: C.accentSoft,
      borderTopLeftRadius: 10,
      borderTopRightRadius: 10,
      paddingVertical: 5,
    },
    colPro: { color: C.accent, ...CAPS, letterSpacing: 1.4 },
    tableRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13 },
    tableRowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.sep },
    rowLabel: { flex: 1, color: C.text, ...type(14, F.semi, { noLead: true }) },
    cellFree: { width: 66, alignItems: 'center' },
    cellFreeText: { color: C.dim, ...type(14, F.semi, { noLead: true }) },
    cellPro: { width: 66, alignItems: 'center', backgroundColor: C.accentSoft, paddingVertical: 8 },
    cellProText: { color: C.accent, ...type(15, F.extra, { noLead: true }) },


    plan: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 13,
      backgroundColor: C.card,
      borderRadius: R.lg,
      padding: 15,
      borderWidth: 2,
      borderColor: 'transparent',
    },
    planActive: { borderColor: C.accent },
    radio: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 2,
      borderColor: C.card3,
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioOn: { backgroundColor: C.accent, borderColor: C.accent },
    planTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, rowGap: 4 },
    planName: { color: C.dim, ...type(16, F.bold, { noLead: true }) },
    planPer: { color: C.dim, ...type(13, F.reg, { noLead: true }), marginTop: 3 },
    planPrice: { color: C.text, ...type(18, F.extra, { noLead: true }) },
    saveText: { color: C.green, ...CAPS, marginTop: 3 },

    bestTag: {
      backgroundColor: C.accentSoft,
      borderRadius: R.pill,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    bestTagText: { color: C.accent, ...CAPS, fontSize: 10 },

    footer: {
      backgroundColor: C.card,
      paddingHorizontal: 22,
      paddingTop: 16,
      borderTopLeftRadius: R.xl,
      borderTopRightRadius: R.xl,
    },
    legal: {
      color: C.dim,
      ...type(12, F.reg),
      textAlign: 'center',
      marginTop: 10,
    },
    legalRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 18, rowGap: 6, marginTop: 10 },
    legalLink: { color: C.dim, ...type(12, F.semi, { noLead: true }) },
    notice: { color: C.text, ...type(14, F.semi), textAlign: 'center', marginBottom: 10 },
    store: { alignItems: 'center', gap: 14, paddingVertical: 24 },
    storeText: { color: C.dim, ...type(15, F.reg), textAlign: 'center' },
    small: { color: C.dim, ...type(12, F.reg), textAlign: 'center', marginTop: 16 },
  });
