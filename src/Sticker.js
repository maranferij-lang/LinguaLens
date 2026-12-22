// A sticker with an object: a real cut-out along the silhouette.
//
// Why not a round crop: a circle is the same screenshot, just in a different frame.
// The background inside stays, the shape is the same for everything, and the feeling of a collection
// does not arise. Here the object is cut out along ITS OWN outline: the model returns
// a silhouette polygon (10-24 points), and an SVG mask shows only what is inside.
//
// Mechanics: a <ClipPath> with the polygon → everything outside the polygon is transparent.
// The outline is drawn with the same polygon, so it follows the edge of the object exactly,
// not a circle around it.
//
// If there is no outline (the model did not provide one or gave garbage), we fall back to a round
// mask. It is noticeably worse, but never empty.
import { useMemo } from 'react';
import { Image, View } from 'react-native';
import Svg, { ClipPath, Defs, Image as SvgImage, Path } from 'react-native-svg';
import { outlinePath } from './crop.js';
import { photoUri } from './photos';
import { useTheme } from './theme';

function Cut({ word, size, ringColor, ringWidth }) {
  const uri = photoUri(word.photo);
  const path = useMemo(() => outlinePath(word.outline, word.box, size, word.ratio), [word, size]);
  const id = useMemo(() => 'cut' + Math.random().toString(36).slice(2, 8), []);

  // no outline: a circle
  if (!path) {
    return (
      <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }}>
        <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
      </View>
    );
  }

  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <Defs>
        <ClipPath id={id}>
          <Path d={path} />
        </ClipPath>
      </Defs>
      <SvgImage
        href={{ uri }}
        x="0"
        y="0"
        width={size}
        height={size}
        preserveAspectRatio="xMidYMid slice"
        clipPath={`url(#${id})`}
      />
      {/* Outline along the silhouette itself, not a circle around it */}
      <Path d={path} fill="none" stroke={ringColor} strokeWidth={ringWidth} strokeLinejoin="round" />
    </Svg>
  );
}

// A small sticker for a dictionary row.
export function Sticker({ word, size = 48, style }) {
  const { C } = useTheme();
  if (!word.photo) return null;
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Cut word={word} size={size} ringColor={C.accent} ringWidth={1.6} />
    </View>
  );
}

// A large sticker for the result card and the back of the flashcard.
// Under it is a soft accent spot: it gives the object "ground" and holds
// the composition when the silhouette is narrow.
export function StickerLarge({ word, size = 132, style }) {
  const { C } = useTheme();
  if (!word.photo) return null;
  return (
    <View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]}>
      <View
        style={{
          position: 'absolute',
          width: size * 0.86,
          height: size * 0.86,
          borderRadius: size,
          backgroundColor: C.accentSoft,
        }}
      />
      <Cut word={word} size={size} ringColor={C.accent} ringWidth={2.2} />
    </View>
  );
}
