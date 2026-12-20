// The test app gets its own package so it installs next to the technicians' app instead of replacing it.
module.exports = ({ config }) => {
  if (process.env.APP_VARIANT !== "development") return config;
  return {
    ...config,
    name: "Purifreze DEV",
    android: { ...config.android, package: "com.joeadmin.purifrezemovil.dev" },
    ios: { ...config.ios, bundleIdentifier: "com.joeadmin.purifrezemovil.dev" },
  };
};
