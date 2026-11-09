const { withXcodeProject } = require('@expo/config-plugins');

module.exports = function withXcodeScriptSandboxing(config) {
  return withXcodeProject(config, config => {
    const bundleIdentifier = config.ios?.bundleIdentifier;
    const buildConfigurations = config.modResults.pbxXCBuildConfigurationSection();

    for (const buildConfiguration of Object.values(buildConfigurations)) {
      const configuredBundleIdentifier = String(
        buildConfiguration?.buildSettings?.PRODUCT_BUNDLE_IDENTIFIER ?? '',
      ).replace(/^"(.*)"$/, '$1');

      if (
        configuredBundleIdentifier === bundleIdentifier
      ) {
        buildConfiguration.buildSettings.ENABLE_USER_SCRIPT_SANDBOXING = 'NO';
      }
    }

    return config;
  });
};
