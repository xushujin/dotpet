import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { checkVersion } from '../../scripts/check-version.mjs';
import { collectInstallers, prepareBundleDirectory } from '../../scripts/collect-installers.mjs';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'dotpet-ci-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}
async function write(root, file, data) {
  const path = join(root, file);
  await mkdir(join(path, '..'), { recursive: true });
  await writeFile(path, typeof data === 'object' ? JSON.stringify(data) : data);
}
async function versions(root, version = '0.1.1') {
  await write(root, 'package.json', { name: 'dotpet', version });
  await write(root, 'package-lock.json', { version, packages: { '': { version } } });
  await write(root, 'src-tauri/tauri.conf.json', { version });
  await write(
    root,
    'src-tauri/Cargo.toml',
    `[package]\nname = "dotpet"\nversion = "${version}"\n\n[dependencies]\ntauri = "2"\n`,
  );
  await write(
    root,
    'src-tauri/Cargo.lock',
    `[[package]]\nname = "other"\nversion = "9.9.9"\n\n[[package]]\nname = "dotpet"\nversion = "${version}"\n`,
  );
}

test('validates all manifest versions and a matching release tag', async (t) => {
  const root = await fixture(t);
  await versions(root);
  assert.equal(await checkVersion(root, 'v0.1.1'), '0.1.1');
});
test('rejects a stale Cargo lockfile and a mismatched tag', async (t) => {
  const root = await fixture(t);
  await versions(root);
  await assert.rejects(checkVersion(root, 'v0.2.0'), /Tag.*does not match/);
  await write(root, 'src-tauri/Cargo.lock', '[[package]]\nname = "dotpet"\nversion = "0.1.0"\n');
  await assert.rejects(checkVersion(root), /Cargo.lock.*does not match/);
});
test('rejects versions that cannot be used for Windows MSI', async (t) => {
  const root = await fixture(t);
  await versions(root, '1.0.0-beta.1');
  await assert.rejects(checkVersion(root), /major.minor.patch/);
  await versions(root, '256.0.0');
  await assert.rejects(checkVersion(root), /Windows MSI/);
});

const cases = [
  [
    'windows-x64',
    'x86_64-pc-windows-msvc',
    ['nsis/Dotpet_0.1.1_x64-setup.exe', 'msi/Dotpet_0.1.1_x64_en-US.msi'],
  ],
  [
    'linux-x64',
    'x86_64-unknown-linux-gnu',
    ['deb/Dotpet_0.1.1_amd64.deb', 'appimage/Dotpet_0.1.1_amd64.AppImage'],
  ],
  ['macos-universal', 'universal-apple-darwin', ['dmg/Dotpet_0.1.1_universal.dmg']],
];
for (const [platform, target, files] of cases) {
  test(`collects only ${platform} installers with verified checksums`, async (t) => {
    const root = await fixture(t);
    const base = `src-tauri/target/${target}/release/bundle`;
    for (const file of files) await write(root, `${base}/${file}`, `installer:${file}`);
    await write(root, `${base}/unrelated/internal-tool.exe`, 'do not upload');
    const result = await collectInstallers({
      root,
      platform,
      target,
      version: '0.1.1',
      commit: 'abc123',
    });
    assert.equal(result.files.length, files.length);
    assert.equal((await readdir(result.destination)).length, files.length + 2);
    const checksums = await readFile(join(result.destination, 'SHA256SUMS.txt'), 'utf8');
    for (const file of result.files) {
      const contents = await readFile(join(result.destination, file.name));
      assert.equal(file.sha256, createHash('sha256').update(contents).digest('hex'));
      assert.ok(checksums.includes(`${file.sha256}  ${file.name}\n`));
    }
    const info = JSON.parse(await readFile(join(result.destination, 'build-info.json'), 'utf8'));
    assert.equal(info.target, target);
    assert.equal(info.commit, 'abc123');
  });
}
test('missing one required package fails without overwriting previous staged output', async (t) => {
  const root = await fixture(t);
  await write(
    root,
    'src-tauri/target/x86_64-unknown-linux-gnu/release/bundle/deb/Dotpet_0.1.1_amd64.deb',
    'deb',
  );
  await write(root, 'artifacts/installers/linux-x64/previous.txt', 'keep');
  await assert.rejects(
    collectInstallers({
      root,
      platform: 'linux-x64',
      target: 'x86_64-unknown-linux-gnu',
      version: '0.1.1',
    }),
    /Missing required .AppImage/,
  );
  assert.equal(
    await readFile(join(root, 'artifacts/installers/linux-x64/previous.txt'), 'utf8'),
    'keep',
  );
});
test('rejects stale, empty, and incorrectly targeted packages', async (t) => {
  const root = await fixture(t);
  const path =
    'src-tauri/target/universal-apple-darwin/release/bundle/dmg/Dotpet_0.1.0_universal.dmg';
  const options = {
    root,
    platform: 'macos-universal',
    target: 'universal-apple-darwin',
    version: '0.1.1',
  };
  await write(root, path, 'stale');
  await assert.rejects(collectInstallers(options), /Stale/);
  await rm(join(root, path));
  await write(root, path.replace('0.1.0', '0.1.1'), '');
  await assert.rejects(collectInstallers(options), /empty/);
  await assert.rejects(collectInstallers({ ...options, target: '../other' }), /Unsupported/);
});

test('preparing a new version removes stale installers but preserves cached dependencies', async (t) => {
  const root = await fixture(t);
  const release = 'src-tauri/target/x86_64-unknown-linux-gnu/release';
  await write(root, `${release}/bundle/deb/Dotpet_0.1.0_amd64.deb`, 'old');
  await write(root, `${release}/deps/cached.rlib`, 'compiled dependency');
  await prepareBundleDirectory(root, 'linux-x64', 'x86_64-unknown-linux-gnu');
  await assert.rejects(readdir(join(root, release, 'bundle')), { code: 'ENOENT' });
  assert.equal(
    await readFile(join(root, release, 'deps/cached.rlib'), 'utf8'),
    'compiled dependency',
  );
  await assert.rejects(prepareBundleDirectory(root, 'linux-x64', '../other'), /Unsupported/);
});
