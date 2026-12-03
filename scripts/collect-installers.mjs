import {
  readdir,
  stat,
  mkdir,
  rm,
  copyFile,
  readFile,
  writeFile,
  appendFile,
} from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkVersion } from './check-version.mjs';

export const installerPlatforms = {
  'windows-x64': {
    target: 'x86_64-pc-windows-msvc',
    formats: [
      ['nsis', '.exe'],
      ['msi', '.msi'],
    ],
  },
  'linux-x64': {
    target: 'x86_64-unknown-linux-gnu',
    formats: [
      ['deb', '.deb'],
      ['appimage', '.AppImage'],
    ],
  },
  'macos-universal': {
    target: 'universal-apple-darwin',
    formats: [['dmg', '.dmg']],
  },
};

function bundleDirectory(root, platform, target) {
  const config = installerPlatforms[platform];
  if (!config || config.target !== target)
    throw new Error(`Unsupported platform/target: ${platform}/${target}`);
  return resolve(root, 'src-tauri', 'target', target, 'release', 'bundle');
}

export async function prepareBundleDirectory(root, platform, target) {
  // Cached Rust dependencies are useful; cached installers from another version are not.
  await rm(bundleDirectory(root, platform, target), { recursive: true, force: true });
}

export async function collectInstallers({
  root = process.cwd(),
  platform,
  target,
  version,
  commit,
  runUrl,
}) {
  const bundle = bundleDirectory(root, platform, target);
  const config = installerPlatforms[platform];
  if (!/^\d+\.\d+\.\d+$/.test(version ?? ''))
    throw new Error('A validated build version is required.');
  const files = [];
  for (const [folder, extension] of config.formats) {
    const directory = join(bundle, folder);
    const entries = await readdir(directory, { withFileTypes: true }).catch((error) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    const matches = entries.filter((entry) => entry.isFile() && entry.name.endsWith(extension));
    if (!matches.length) throw new Error(`Missing required ${extension} installer in ${directory}`);
    for (const entry of matches) {
      if (!entry.name.includes(`_${version}_`))
        throw new Error(`Stale or unexpected installer: ${entry.name}`);
      const path = join(directory, entry.name);
      const { size } = await stat(path);
      if (!size) throw new Error(`Installer is empty: ${entry.name}`);
      files.push({ name: entry.name, path, bytes: size });
    }
  }
  files.sort((a, b) => a.name.localeCompare(b.name, 'en'));
  // Validate the complete set before replacing a previous staging directory.
  const destination = resolve(root, 'artifacts', 'installers', platform);
  await rm(destination, { recursive: true, force: true });
  await mkdir(destination, { recursive: true });
  const manifest = [];
  for (const file of files) {
    const sha256 = createHash('sha256')
      .update(await readFile(file.path))
      .digest('hex');
    await copyFile(file.path, join(destination, file.name));
    manifest.push({ name: file.name, bytes: file.bytes, sha256 });
  }
  await writeFile(
    join(destination, 'SHA256SUMS.txt'),
    manifest.map((file) => `${file.sha256}  ${file.name}\n`).join(''),
  );
  await writeFile(
    join(destination, 'build-info.json'),
    JSON.stringify(
      {
        version,
        platform,
        target,
        commit: commit ?? null,
        runUrl: runUrl ?? null,
        builtAt: new Date().toISOString(),
        files: manifest,
      },
      null,
      2,
    ) + '\n',
  );
  return { destination, files: manifest };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const version = await checkVersion();
    if (process.env.BUILD_VERSION !== version)
      throw new Error('Build version differs from the validated check job.');
    if (process.argv.includes('--prepare')) {
      await prepareBundleDirectory(
        process.cwd(),
        process.env.BUILD_PLATFORM,
        process.env.BUILD_TARGET,
      );
      console.log('Removed previous installers; compiled Rust dependencies are preserved.');
      process.exit(0);
    }
    const result = await collectInstallers({
      platform: process.env.BUILD_PLATFORM,
      target: process.env.BUILD_TARGET,
      version,
      commit: process.env.GITHUB_SHA,
      runUrl:
        process.env.GITHUB_SERVER_URL && process.env.GITHUB_REPOSITORY && process.env.GITHUB_RUN_ID
          ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
          : undefined,
    });
    console.log(`Collected ${result.files.length} installers in ${result.destination}`);
    if (process.env.GITHUB_STEP_SUMMARY)
      await appendFile(
        process.env.GITHUB_STEP_SUMMARY,
        `### ${process.env.BUILD_PLATFORM} · ${version}\n\n` +
          result.files
            .map((file) => `- ${file.name} (${(file.bytes / 1048576).toFixed(2)} MiB)\n`)
            .join('') +
          '\nSHA-256 checksums are included in the artifact.\n',
      );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
