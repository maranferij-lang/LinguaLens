// What was found: the sticker, the word, the example, save or scan again
import * as Haptics from 'expo-haptics';
import { useMemo, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { StickerLarge } from './Sticker';
import { IcSpeaker } from './icons';
import { speak } from './speech';
import { F, R, useTheme } from './theme';
import { FadeIn, GradBtn, Press, SecBtn, Sheet } from './ui';

export default function ResultSheet({ result, saved, onSave, onClose, onScanAgain, t }) {
  const { C } = useTheme();
  const s = useMemo(() => makeStyles(C), [C]);
  const saving = useRef(false);

  async function save() {
    if (saving.current) return; // a double tap must not add two words
    saving.current = true;
    const ok = await onSave();
    saving.current = false;
    if (ok) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }

  return (
    <Sheet visible={!!result} onClose={onClose} closeLabel={t('close')}>
      {result ? (
        <>
          {result.photo ? (
            <FadeIn style={{ alignItems: 'center', marginBottom: 14 }}>
              <StickerLarge word={result} size={132} />
            </FadeIn>
          ) : null}
          <View style={s.wordRow}>
            <Text style={s.word}>{result.word}</Text>
            <Press style={s.speakBtn} onPress={() => speak(result.word, result.lang)} accessibilityLabel={t('listen')}>
              <IcSpeaker size={20} color={C.accent} />
            </Press>
          </View>
          {result.ipa ? <Text style={s.ipa}>{result.ipa}</Text> : null}
          <Text style={s.translation}>{result.translation}</Text>

          {result.example ? (
            <Press style={s.exampleBox} onPress={() => speak(result.example, result.lang)} accessibilityHint={t('listen')}>
              <View style={s.exampleSpeaker}>
                <IcSpeaker size={15} color={C.dim} />
              </View>
              <Text style={s.example}>“{result.example}”</Text>
              <Text style={s.exampleTr}>{result.exampleTranslation}</Text>
            </Press>
          ) : null}

          <View style={s.btns}>
            {saved ? (
              <View style={s.savedBadge}>
                <Text style={s.savedText} accessibilityLiveRegion="polite">{t('saved')}</Text>
              </View>
            ) : (
              <GradBtn title={t('saveScan')} onPress={save} />
            )}
            <SecBtn title={t('scanAgain')} onPress={onScanAgain} />
          </View>
        </>
      ) : null}
    </Sheet>
  );
}

const makeStyles = (C) =>
  StyleSheet.create({
    wordRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
    word: { flexShrink: 1, color: C.text, fontSize: 34, letterSpacing: -0.75, fontFamily: F.bold, textAlign: 'center' },
    speakBtn: { backgroundColor: C.card2, width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
    ipa: {
      color: C.accent,
      fontSize: 15,
      fontFamily: F.bold,
      marginTop: 10,
      alignSelf: 'center',
      backgroundColor: C.accentSoft,
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 14,
      overflow: 'hidden',
    },
    translation: { color: C.text, fontSize: 20, fontFamily: F.reg, letterSpacing: -0.12, textAlign: 'center', marginTop: 8, opacity: 0.85 },
    exampleBox: { backgroundColor: C.card2, borderRadius: R.md, padding: 14, marginTop: 20 },
    exampleSpeaker: { position: 'absolute', top: 10, right: 10 },
    example: { color: C.text, fontSize: 15, fontFamily: F.reg, lineHeight: 22, paddingRight: 20 },
    exampleTr: { color: C.dim, fontSize: 13, fontFamily: F.reg, marginTop: 6, lineHeight: 19 },
    btns: { marginTop: 20, gap: 10 },
    savedBadge: { borderRadius: R.lg, paddingVertical: 15, alignItems: 'center', backgroundColor: C.greenSoft },
    savedText: { color: C.green, fontSize: 17, fontFamily: F.semi },
  });
