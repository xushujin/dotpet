import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { collectInstallers } from '../../scripts/collect-installers.mjs';
import { prepareRelease } from '../../scripts/prepare-release.mjs';

const version = '1.0.1';
const commit = 'a'.repeat(40);
const plans = [
  [
    'windows-x64',
    'x86_64-pc-windows-msvc',
    ['nsis/Dotpet_1.0.1_x64-setup.exe', 'msi/Dotpet_1.0.1_x64_en-US.msi'],
  ],
  [
    'linux-x64',
    'x86_64-unknown-linux-gnu',
    ['deb/Dotpet_1.0.1_amd64.deb', 'appimage/Dotpet_1.0.1_amd64.AppImage'],
  ],
  ['macos-universal', 'universal-apple-darwin', ['dmg/Dotpet_1.0.1_universal.dmg']],
];

function artifact(root, platform) {
  return join(root, 'artifacts', 'downloaded', `Dotpet-${version}-${platform}`);
}
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'dotpet-release-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const [platform, target, files] of plans) {
    for (const file of files) {
      const path = join(root, 'src-tauri', 'target', target, 'release', 'bundle', file);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, `Installer ${file}`);
    }
    const staged = await collectInstallers({ root, platform, target, version, commit });
    await cp(staged.destination, artifact(root, platform), { recursive: true });
  }
  return { root, version, commit, tag: `v${version}` };
}
async function editManifest(root, platform, edit) {
  const path = join(artifact(root, platform), 'build-info.json');
  const manifest = JSON.parse(await readFile(path, 'utf8'));
  edit(manifest);
  await writeFile(path, JSON.stringify(manifest));
}

test('release contains five installers, separate build metadata, and combined checksums', async (t) => {
  const options = await fixture(t);
  const result = await prepareRelease(options);
  assert.equal(result.installers.length, 5);
  assert.equal((await readdir(result.directory)).length, 9);
  const lines = (await readFile(join(result.directory, 'SHA256SUMS.txt'), 'utf8'))
    .trim()
    .split('\n');
  assert.equal(lines.length, 5);
  for (const line of lines) {
    const [sha, name] = line.split('  ');
    assert.equal(
      createHash('sha256')
        .update(await readFile(join(result.directory, name)))
        .digest('hex'),
      sha,
    );
  }
  for (const [platform] of plans) {
    const info = JSON.parse(
      await readFile(join(result.directory, `build-info-${platform}.json`), 'utf8'),
    );
    assert.equal(info.commit, commit);
  }
  assert.match(await readFile(result.notes, 'utf8'), /Dotpet 1\.0\.1/);
});

test('a missing platform prevents release preparation and preserves previous staging', async (t) => {
  const options = await fixture(t);
  await rm(artifact(options.root, 'macos-universal'), { recursive: true });
  const previous = join(options.root, 'artifacts', 'release', 'previous.txt');
  await mkdir(dirname(previous), { recursive: true });
  await writeFile(previous, 'keep');
  await assert.rejects(prepareRelease(options), { code: 'ENOENT' });
  assert.equal(await readFile(previous, 'utf8'), 'keep');
});

test('mismatched version, commit, or target cannot be published', async (t) => {
  const options = await fixture(t);
  await assert.rejects(prepareRelease({ ...options, tag: 'v1.0.0' }), /tag must match/);
  await editManifest(options.root, 'linux-x64', (manifest) => {
    manifest.commit = 'b'.repeat(40);
  });
  await assert.rejects(prepareRelease(options), /metadata does not match/);
  await editManifest(options.root, 'linux-x64', (manifest) => {
    manifest.commit = commit;
    manifest.target = 'aarch64-unknown-linux-gnu';
  });
  await assert.rejects(prepareRelease(options), /metadata does not match/);
});

test('tampered installer bytes or checksum sidecars prevent publication', async (t) => {
  const options = await fixture(t);
  const path = join(artifact(options.root, 'windows-x64'), 'Dotpet_1.0.1_x64-setup.exe');
  const original = await readFile(path);
  await writeFile(path, Buffer.alloc(original.length, 42));
  await assert.rejects(prepareRelease(options), /checksum mismatch/);
  await writeFile(path, original);
  await writeFile(join(artifact(options.root, 'windows-x64'), 'SHA256SUMS.txt'), 'invalid\n');
  await assert.rejects(prepareRelease(options), /checksum mismatch/);
});

test('missing one installer format fails even when the remaining manifest is valid', async (t) => {
  const options = await fixture(t);
  await editManifest(options.root, 'windows-x64', (manifest) => {
    manifest.files = manifest.files.filter((file) => !file.name.endsWith('.msi'));
  });
  await assert.rejects(prepareRelease(options), /Missing required .msi/);
});

test('unsafe or duplicate filenames are rejected', async (t) => {
  const options = await fixture(t);
  await editManifest(options.root, 'windows-x64', (manifest) => {
    manifest.files.push(manifest.files[0]);
  });
  await assert.rejects(prepareRelease(options), /Invalid or duplicate/);
  await editManifest(options.root, 'windows-x64', (manifest) => {
    manifest.files.pop();
    manifest.files[0].name = '../outside.exe';
  });
  await assert.rejects(prepareRelease(options), /Invalid or duplicate/);
});
