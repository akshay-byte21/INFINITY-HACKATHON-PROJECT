const { withAndroidManifest } = require('expo/config-plugins');

// Prevents Android Auto Backup from restoring stale AsyncStorage tokens on fresh installs.
module.exports = function withDisableBackup(config) {
  return withAndroidManifest(config, (modConfig) => {
    const manifestRoot = modConfig.modResults.manifest;
    if (!manifestRoot.$) manifestRoot.$ = {};
    manifestRoot.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    const application = manifestRoot.application?.[0];
    if (application) {
      if (!application.$) application.$ = {};
      application.$['android:allowBackup'] = 'false';
      const existing = (application.$['tools:replace'] || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (!existing.includes('android:allowBackup')) {
        existing.push('android:allowBackup');
      }
      application.$['tools:replace'] = existing.join(',');
    }
    return modConfig;
  });
};
