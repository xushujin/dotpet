import { copyFile, lstat, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkVersion } from './check-version.mjs';
import { installerPlatforms } from './collect-installers.mjs';

export async function prepareRelease({ root = process.cwd(), version, commit, tag }) {
  if (!/^\d+\.\d+\.\d+$/.test(version ?? '') || tag !== `v${version}`)
    throw new Error('Release tag must match the validated version.');
  if (!/^[a-f0-9]{40}$/.test(commit ?? '')) throw new Error('A full build commit SHA is required.');
  const assets = [];
  const manifests = [];
  const names = new Set();
  for (const [platform, config] of Object.entries(installerPlatforms)) {
    const directory = resolve(root, 'artifacts', 'downloaded', `Dotpet-${version}-${platform}`);
    const rawManifest = await readFile(join(directory, 'build-info.json'), 'utf8');
    const manifest = JSON.parse(rawManifest);
    if (
      manifest.version !== version ||
      manifest.platform !== platform ||
      manifest.target !== config.target ||
      manifest.commit !== commit
    )
      throw new Error(`Build metadata does not match this release: ${platform}`);
    if (!Array.isArray(manifest.files) || !manifest.files.length)
      throw new Error(`No installers in manifest: ${platform}`);
    const formats = new Set();
    const checksums = await readFile(join(directory, 'SHA256SUMS.txt'), 'utf8');
    for (const file of manifest.files) {
      if (
        typeof file.name !== 'string' ||
        !/^[A-Za-z0-9_.-]+$/.test(file.name) ||
        !file.name.startsWith(`Dotpet_${version}_`) ||
        names.has(file.name)
      )
        throw new Error(`Invalid or duplicate installer name: ${platform}`);
      const format = config.formats.find(([, extension]) => file.name.endsWith(extension));
      if (!format) throw new Error(`Unexpected installer format: ${file.name}`);
      if (
        !/^[a-f0-9]{64}$/.test(file.sha256) ||
        !Number.isSafeInteger(file.bytes) ||
        file.bytes <= 0
      )
        throw new Error(`Invalid checksum or size: ${file.name}`);
      const path = join(directory, file.name);
      const info = await lstat(path);
      if (!info.isFile() || info.size !== file.bytes)
        throw new Error(`Installer size or file type mismatch: ${file.name}`);
      const sha256 = createHash('sha256')
        .update(await readFile(path))
        .digest('hex');
      if (sha256 !== file.sha256 || !checksums.split(/\r?\n/).includes(`${sha256}  ${file.name}`))
        throw new Error(`Installer checksum mismatch: ${file.name}`);
      formats.add(format[1]);
      names.add(file.name);
      assets.push({ name: file.name, path, sha256 });
    }
    for (const [, extension] of config.formats) {
      if (!formats.has(extension)) throw new Error(`Missing required ${extension} for ${platform}`);
    }
    manifests.push({ name: `build-info-${platform}.json`, contents: rawManifest });
  }

  // Check the entire three-platform set before touching the release staging area.
  const directory = resolve(root, 'artifacts', 'release');
  await rm(directory, { recursive: true, force: true });
  await mkdir(directory, { recursive: true });
  assets.sort((a, b) => a.name.localeCompare(b.name, 'en'));
  for (const asset of assets) await copyFile(asset.path, join(directory, asset.name));
  for (const manifest of manifests)
    await writeFile(join(directory, manifest.name), manifest.contents);
  await writeFile(
    join(directory, 'SHA256SUMS.txt'),
    assets.map((asset) => `${asset.sha256}  ${asset.name}\n`).join(''),
  );
  const notes = resolve(root, 'artifacts', 'release-notes.md');
  await writeFile(
    notes,
    `Dotpet ${version} · 小小陪伴，点点快乐。\n\n` +
      '| 平台 | 安装包 | 架构 |\n| --- | --- | --- |\n' +
      '| Windows | EXE / MSI | x64 |\n| Ubuntu | DEB / AppImage | x64 |\n' +
      '| macOS | DMG | Intel + Apple Silicon（Universal）|\n\n' +
      '从本页 Assets 下载对应平台的安装包。SHA256SUMS.txt 包含全部安装包校验和，' +
      'build-info-*.json 记录每个平台的构建信息。\n\n' +
      `构建提交：\`${commit}\`。\n\n` +
      '这些安装包尚未配置 Windows 开发者证书签名或 Apple Developer ID 签名与公证。\n',
  );
  return { directory, notes, installers: assets.map((asset) => asset.name) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const version = await checkVersion(process.cwd(), process.env.GITHUB_REF_NAME);
    if (process.env.BUILD_VERSION !== version)
      throw new Error('Release version differs from checks.');
    const result = await prepareRelease({
      version,
      commit: process.env.GITHUB_SHA,
      tag: process.env.GITHUB_REF_NAME,
    });
    console.log(
      `Verified ${result.installers.length} installers for ${process.env.GITHUB_REF_NAME}: ${result.directory}`,
    );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
