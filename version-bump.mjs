import { readFileSync, writeFileSync } from 'fs';

const targetVersion = process.env.npm_package_version;

if (!targetVersion) {
  console.error('version-bump: run this through `npm version`, which sets npm_package_version.');
  process.exit(1);
}

// Keep manifest.json in step with the package version; the Community directory
// reads this file, and the release tag must match it exactly.
const manifest = JSON.parse(readFileSync('manifest.json', 'utf8'));
const { minAppVersion } = manifest;
manifest.version = targetVersion;
writeFileSync('manifest.json', JSON.stringify(manifest, null, 2) + '\n');

// versions.json lets Obsidian pick a compatible release for older app versions.
const versions = JSON.parse(readFileSync('versions.json', 'utf8'));
versions[targetVersion] = minAppVersion;
writeFileSync('versions.json', JSON.stringify(versions, null, 2) + '\n');

console.log(`version-bump: ${targetVersion} (minAppVersion ${minAppVersion})`);
