/**
 * Dynamic Expo config layered over app.json.
 *
 * APP_VARIANT (set per EAS build profile in eas.json; defaults to "development" locally):
 *  - development: dev client, package suffix ".dev", cleartext HTTP allowed (local backend over http://10.0.2.2)
 *  - preview / production: cleartext HTTP disabled (HTTPS backend only)
 *
 * EAS_PROJECT_ID is filled in after `eas init` (see README). It is needed for Expo push tokens.
 */
const VARIANT = process.env.APP_VARIANT || 'development';
const IS_DEV = VARIANT === 'development';

module.exports = ({ config }) => {
  const projectId = process.env.EAS_PROJECT_ID || config.extra?.eas?.projectId;

  return {
    ...config,
    name: IS_DEV ? `${config.name} (Dev)` : config.name,
    android: {
      ...config.android,
      package: IS_DEV ? `${config.android.package}.dev` : config.android.package,
      // google-services.json is only needed for FCM push. It is never committed (see .gitignore).
      ...(process.env.GOOGLE_SERVICES_JSON ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON } : {}),
    },
    plugins: [
      ...config.plugins,
      [
        'expo-build-properties',
        {
          android: {
            usesCleartextTraffic: IS_DEV,
          },
        },
      ],
    ],
    extra: {
      ...config.extra,
      appVariant: VARIANT,
      ...(projectId ? { eas: { projectId } } : {}),
    },
  };
};
