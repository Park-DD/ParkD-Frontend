const withClerkNativeComponents = require('@clerk/expo-native-components/app.plugin.js');

const pluginLoadMessages = new Set([
  '✅ Clerk iOS plugin loaded',
  '✅ Clerk Android plugin loaded',
]);

module.exports = function withQuietClerkNativeComponents(config, options) {
  if (process.env.EXPO_DEBUG === '1') {
    return withClerkNativeComponents(config, options);
  }

  // Expo evaluates config repeatedly. Filter these exact messages during synchronous registration.
  const log = console.log;
  console.log = (...args) => {
    if (args.length !== 1 || !pluginLoadMessages.has(args[0])) {
      log.apply(console, args);
    }
  };
  try {
    return withClerkNativeComponents(config, options);
  } finally {
    console.log = log;
  }
};
