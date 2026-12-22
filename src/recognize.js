// From a camera shot to a word card with a sticker
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { recognizeImage } from './api';
import { cropSquare } from './crop.js';
import { dropPhoto } from './photos';

const edit = (uri, actions, options) => manipulateAsync(uri, actions, { format: SaveFormat.JPEG, ...options });

// Returns { card, left }. card.photo is a temporary file: the caller keeps it or drops it.
export async function recognizeShot(shot, lang, nativeLang) {
  let small;
  try {
    small = await edit(shot.uri, [{ resize: { width: 1024 } }], { compress: 0.6, base64: true });
    const { card, left } = await recognizeImage(small.base64, lang, nativeLang);
    return { left, card: { ...card, ratio: small.width / small.height, photo: await sticker(shot, small, card.box) } };
  } finally {
    // Several megabytes each, and the promise in the privacy policy
    dropPhoto(shot.uri);
    dropPhoto(small?.uri);
  }
}

// A square with the object. Cut from the full photo, so a small object stays sharp.
async function sticker(shot, small, box) {
  if (!box) return null;
  try {
    // The camera may report the sizes before rotation, the edited copy is always upright
    const portrait = small.width < small.height;
    const W = portrait ? Math.min(shot.width, shot.height) : Math.max(shot.width, shot.height);
    const H = (W * small.height) / small.width;
    const c = cropSquare(W, H, box);
    if (!c) return null;
    const side = Math.floor(c.side);
    const file = await edit(
      shot.uri,
      [{ crop: { originX: Math.floor(c.left), originY: Math.floor(c.top), width: side, height: side } }, { resize: { width: 400 } }],
      { compress: 0.75 }
    );
    return file.uri;
  } catch (_) {
    return null; // a word without a picture is still a word
  }
}
