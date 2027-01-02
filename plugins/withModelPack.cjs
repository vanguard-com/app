const fs = require('node:fs');
const path = require('node:path');
const { withAppBuildGradle, withDangerousMod, withSettingsGradle } = require('expo/config-plugins');

/**
 * Google Play refuses an app whose main part is over 200 MB to download. The scene model and the 3 D-FINE models move to an
 * install-time asset pack, which Play delivers together with the app. Only an app bundle carries the pack, so an APK
 * has to be made from the bundle: a plain assembleRelease would miss these models.
 */
const PACK = 'model_pack';
/** React Native's resource names for the models, which the patched TFLite loader also looks for in the assets. */
const OBJECT_MODELS = { 'dfine-l': 'dfinel', 'dfine-s': 'dfines', 'dfine-rooms': 'dfinerooms' };
const assets = (root) => path.join(root, PACK, 'src/main/assets');

module.exports = function withModelPack(config) {
  config = withDangerousMod(config, [
    'android',
    (mod) => {
      const { platformProjectRoot, projectRoot } = mod.modRequest;
      const models = path.join(assets(platformProjectRoot), 'models');
      fs.mkdirSync(models, { recursive: true });
      for (const [file, name] of Object.entries(OBJECT_MODELS))
        fs.copyFileSync(
          path.join(projectRoot, 'assets/models', `${file}.tflite`),
          path.join(models, `assets_models_${name}.tflite`),
        );
      fs.writeFileSync(
        path.join(platformProjectRoot, PACK, 'build.gradle'),
        `apply plugin: 'com.android.asset-pack'

assetPack {
    packName = '${PACK}'
    dynamicDelivery {
        deliveryType = 'install-time'
    }
}
`,
      );
      return mod;
    },
  ]);
  config = withSettingsGradle(config, (mod) => {
    const line = `include ':${PACK}'`;
    if (!mod.modResults.contents.includes(line)) mod.modResults.contents += `\n${line}\n`;
    return mod;
  });
  return withAppBuildGradle(config, (mod) => {
    if (mod.modResults.contents.includes(PACK)) return mod;
    const marker = '    androidResources {\n';
    if (!mod.modResults.contents.includes(marker)) throw new Error('Review Gradle asset pack hook');
    mod.modResults.contents =
      mod.modResults.contents.replace(
        marker,
        `    assetPacks = [':${PACK}']\n${marker}        noCompress += ['tflite']\n`,
      ) +
      `
// These models are in the asset pack, so the copies Metro adds to the main part are removed.
tasks.configureEach { task ->
    if (task.name == 'createBundleReleaseJsAndAssets') {
        task.doLast {
            def copies = fileTree(task.resourcesDir.get().asFile).matching {
                include 'raw/assets_models_dfine*.tflite'
            }.files
            if (copies.size() != ${Object.keys(OBJECT_MODELS).length}) {
                throw new GradleException("Expected ${Object.keys(OBJECT_MODELS).length} object models, found \${copies}")
            }
            copies.each { it.delete() }
        }
    }
}
`;
    return mod;
  });
};
module.exports.assets = assets;
