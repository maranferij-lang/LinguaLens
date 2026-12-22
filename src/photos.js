// Sticker files. The camera and the image editor write to Caches, which iOS clears whenever it wants,
// and the absolute path changes with every app update. So a saved sticker is moved to Documents
// and the word keeps only the file name.
import * as FS from 'expo-file-system/legacy';

const DIR = FS.documentDirectory + 'stickers/';

export const photoUri = (photo) => (!photo ? null : photo.includes('/') ? photo : DIR + photo);

export async function keepPhoto(uri, id) {
  try {
    await FS.makeDirectoryAsync(DIR, { intermediates: true });
    const name = id + '.jpg';
    await FS.moveAsync({ from: uri, to: DIR + name });
    return name;
  } catch (_) {
    return null;
  }
}

// Also for temporary files: every shot is several megabytes that nobody needs after recognition
export async function dropPhoto(photo) {
  const uri = photoUri(photo);
  if (uri) await FS.deleteAsync(uri, { idempotent: true }).catch(() => {});
}

// Version 1.0 stored absolute paths into Caches. Rescue what iOS has not cleared yet.
export async function migratePhotos(words) {
  if (!words.some((w) => w.photo?.includes('/'))) return words;
  return Promise.all(
    words.map(async (w) => {
      if (!w.photo?.includes('/')) return w;
      const old = `${FS.cacheDirectory}ImageManipulator/${w.photo.split('/').pop()}`;
      return { ...w, photo: await keepPhoto(old, w.id) };
    })
  );
}
