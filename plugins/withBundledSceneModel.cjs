const { Buffer } = require('node:buffer');
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  IOSConfig,
  withAppBuildGradle,
  withDangerousMod,
  withXcodeProject,
} = require('expo/config-plugins');

const { assets } = require('./withModelPack.cjs');
const model = require('../assets/models/scene-models.json').standard;
const cache = path.join(os.homedir(), '.cache', 'llumi-scene-model', model.revision);

function sha256(file) {
  const hash = crypto.createHash('sha256');
  const buffer = Buffer.alloc(4 * 1024 * 1024);
  const handle = fs.openSync(file, 'r');
  try {
    for (let n; (n = fs.readSync(handle, buffer, 0, buffer.length, null)) > 0;)
      hash.update(buffer.subarray(0, n));
  } finally {
    fs.closeSync(handle);
  }
  return hash.digest('hex');
}
const valid = (file, entry) =>
  fs.existsSync(file) && fs.statSync(file).size === entry.bytes && sha256(file) === entry.sha256;

/** The model is too large for the repository, so each build fetches the pinned files and checks them. */
function place(directory) {
  fs.mkdirSync(cache, { recursive: true });
  fs.mkdirSync(directory, { recursive: true });
  for (const entry of model.files) {
    const cached = path.join(cache, entry.name);
    if (!valid(cached, entry)) {
      const url = `https://huggingface.co/${model.repo}/resolve/${model.revision}/${entry.name}`;
      execFileSync(
        'curl',
        // prettier-ignore
        ['--fail', '--location', '--proto', '=https', '--tlsv1.2', '--silent', '--show-error', '--retry', '4', '--retry-all-errors', '-o', cached, url],
        { stdio: 'inherit' },
      );
      if (!valid(cached, entry)) {
        fs.rmSync(cached, { force: true });
        throw new Error(`${entry.name} does not match its reviewed checksum`);
      }
    }
    fs.copyFileSync(cached, path.join(directory, entry.name));
  }
}

module.exports = function withBundledSceneModel(config, { pack = false } = {}) {
  config = withDangerousMod(config, [
    'android',
    (mod) => {
      const root = mod.modRequest.platformProjectRoot;
      place(path.join(pack ? assets(root) : path.join(root, 'app/src/main/assets'), 'scene-model'));
      return mod;
    },
  ]);
  config = withAppBuildGradle(config, (mod) => {
    const marker = '    androidResources {\n';
    const line = "        noCompress += ['gguf']\n";
    if (!mod.modResults.contents.includes(line)) {
      if (!mod.modResults.contents.includes(marker)) throw new Error('Review Gradle asset hook');
      mod.modResults.contents = mod.modResults.contents.replace(marker, marker + line);
    }
    return mod;
  });
  config = withDangerousMod(config, [
    'ios',
    (mod) => {
      place(path.join(mod.modRequest.platformProjectRoot, mod.modRequest.projectName));
      return mod;
    },
  ]);
  return withXcodeProject(config, (mod) => {
    const group = mod.modRequest.projectName;
    for (const { name } of model.files) {
      const filepath = `${group}/${name}`;
      if (!mod.modResults.hasFile(filepath) && !mod.modResults.hasFile(name))
        mod.modResults = IOSConfig.XcodeUtils.addResourceFileToGroup({
          filepath,
          groupName: group,
          project: mod.modResults,
          isBuildFile: true,
          verbose: true,
        });
    }
    return mod;
  });
};
