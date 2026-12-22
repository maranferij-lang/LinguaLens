// Asked once, before the first photo leaves the phone (App Store Guideline 5.1.2(i)):
// what is sent, to whom, and an equal chance to refuse.
import { StyleSheet, Text, View } from 'react-native';
import { AI_PROVIDER } from './config';
import { openLegal } from './links';
import { F, useTheme } from './theme';
import { GradBtn, Press, SecBtn, Sheet } from './ui';

export default function ConsentSheet({ visible, onAgree, onClose, t }) {
  const { C } = useTheme();
  return (
    <Sheet visible={visible} onClose={onClose} closeLabel={t('close')}>
      <Text style={[s.title, { color: C.text }]} accessibilityRole="header">{t('aiTitle')}</Text>
      <Text style={[s.text, { color: C.dim }]}>{t('aiText', { provider: AI_PROVIDER })}</Text>
      <Press onPress={() => openLegal('privacy', t)} style={s.link} accessibilityRole="link">
        <Text style={[s.linkText, { color: C.accent }]}>{t('privacy')}</Text>
      </Press>
      <View style={{ gap: 10 }}>
        <GradBtn title={t('aiAgree')} onPress={onAgree} />
        <SecBtn title={t('aiNo')} onPress={onClose} />
      </View>
    </Sheet>
  );
}

const s = StyleSheet.create({
  title: { fontSize: 22, letterSpacing: -0.31, fontFamily: F.extra },
  text: { fontSize: 15, lineHeight: 22, fontFamily: F.reg, marginTop: 10 },
  link: { alignSelf: 'flex-start', paddingVertical: 14 },
  linkText: { fontSize: 15, fontFamily: F.bold },
});
