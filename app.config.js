// app.json holds the static part. Here is the check that a release build knows its server:
// without it the app would go to the App Store and fail on the very first scan.
// The values are set once in EAS (see DEPLOY.md), not in the repository.
const REQUIRED = {
  EXPO_PUBLIC_API_URL: /^https:\/\/[^\s/]+\.[^\s/]+$/,
  EXPO_PUBLIC_APP_TOKEN: /^\S{16,}$/,
};

module.exports = ({ config }) => {
  if (process.env.APP_VARIANT) {
    const bad = Object.keys(REQUIRED).filter((k) => !REQUIRED[k].test(process.env[k] || ''));
    if (bad.length) {
      const text = `Set ${bad.join(' and ')} in EAS before building "${process.env.APP_VARIANT}" (see DEPLOY.md).`;
      // On the build machine it is an error. On your computer EAS may not show the values yet.
      if (process.env.EAS_BUILD) throw new Error(text);
      console.warn(text);
    }
  }
  return config;
};
