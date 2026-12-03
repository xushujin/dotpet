import { readFile, appendFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function checkVersion(root = process.cwd(), tag) {
  const json = async (path) => JSON.parse(await readFile(resolve(root, path), 'utf8'));
  const [pkg, lock, tauri, cargo, cargoLock] = await Promise.all([
    json('package.json'),
    json('package-lock.json'),
    json('src-tauri/tauri.conf.json'),
    readFile(resolve(root, 'src-tauri/Cargo.toml'), 'utf8'),
    readFile(resolve(root, 'src-tauri/Cargo.lock'), 'utf8'),
  ]);
  const tomlVersion = (section) => section?.match(/^version\s*=\s*"([^"]+)"/m)?.[1];
  const cargoPackage = cargo.split(/^\[package\]\s*$/m)[1]?.split(/^\[/m)[0];
  const lockedPackage = cargoLock
    .split('[[package]]')
    .find((section) => section.match(/^name\s*=\s*"([^"]+)"/m)?.[1] === pkg.name);
  const versions = {
    'package.json': pkg.version,
    'package-lock.json': lock.version,
    'package-lock.json root package': lock.packages?.['']?.version,
    'src-tauri/tauri.conf.json': tauri.version,
    'src-tauri/Cargo.toml': tomlVersion(cargoPackage),
    'src-tauri/Cargo.lock': tomlVersion(lockedPackage),
  };
  const version = pkg.version;
  if (typeof version !== 'string' || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version))
    throw new Error('Use a numeric major.minor.patch version supported by all installers.');
  const [major, minor, patch] = version.split('.').map(Number);
  if (major > 255 || minor > 255 || patch > 65535)
    throw new Error('Windows MSI requires major/minor <= 255 and patch <= 65535.');
  for (const [file, value] of Object.entries(versions)) {
    if (value !== version)
      throw new Error(`${file}: version ${value ?? '(missing)'} does not match ${version}.`);
  }
  if (tag && tag !== `v${version}`)
    throw new Error(`Tag ${tag} does not match application version v${version}.`);
  return version;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const version = await checkVersion(
      process.cwd(),
      process.env.GITHUB_REF_TYPE === 'tag' ? process.env.GITHUB_REF_NAME : undefined,
    );
    if (process.env.GITHUB_OUTPUT)
      await appendFile(process.env.GITHUB_OUTPUT, `version=${version}\n`);
    console.log(`All application versions match: ${version}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
