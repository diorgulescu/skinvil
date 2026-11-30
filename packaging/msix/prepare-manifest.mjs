// SPDX-License-Identifier: GPL-3.0-only
/**
 * Cross-platform MSIX manifest version synchronizer and staging builder for Skinvil.
 *
 * Modes:
 *   1. Sync repository template version from `src-tauri/tauri.conf.json` & `src-tauri/Cargo.toml`:
 *        node packaging/msix/prepare-manifest.mjs --sync-template
 *
 *   2. Stage a complete MSIX input folder (`skinvil.exe`, `Package.appxmanifest`, `Assets/`)
 *      ready for `winapp pack` in GitHub Actions or on a Windows developer machine:
 *        node packaging/msix/prepare-manifest.mjs \
 *          --stage <staging-dir> \
 *          [--exe src-tauri/target/release/skinvil.exe] \
 *          [--version v1.0.0] \
 *          [--arch x64] \
 *          [--use-fallback-identity]
 *
 *      Partner Center values are read from CLI flags or environment variables:
 *        - MSIX_IDENTITY_NAME           -> __MSIX_IDENTITY_NAME__
 *        - MSIX_PUBLISHER               -> __MSIX_PUBLISHER__
 *        - MSIX_PUBLISHER_DISPLAY_NAME  -> __MSIX_PUBLISHER_DISPLAY_NAME__
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const TEMPLATE_MANIFEST_PATH = path.join(__dirname, 'Package.appxmanifest');
const ASSETS_DIR = path.join(__dirname, 'Assets');
const TAURI_CONF_PATH = path.join(REPO_ROOT, 'src-tauri', 'tauri.conf.json');
const CARGO_TOML_PATH = path.join(REPO_ROOT, 'src-tauri', 'Cargo.toml');
const DEFAULT_EXE_PATH = path.join(REPO_ROOT, 'src-tauri', 'target', 'release', 'skinvil.exe');

const FALLBACK_DEV_IDENTITY = {
  identityName: 'SkinvilDev.Skinvil',
  publisher: 'CN=SkinvilDev',
  publisherDisplayName: 'Skinvil Contributors (CI Test)',
};

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function readTauriAndCargoVersion() {
  const tauriConf = JSON.parse(fs.readFileSync(TAURI_CONF_PATH, 'utf8'));
  const tauriVersion = String(tauriConf.version ?? '').trim();
  if (!tauriVersion) {
    throw new Error(`Missing "version" in ${TAURI_CONF_PATH}`);
  }

  const cargoRaw = fs.readFileSync(CARGO_TOML_PATH, 'utf8');
  const packageBlockMatch = cargoRaw.match(/\[package\][\s\S]*?(?=\n\[|$)/);
  const versionMatch = packageBlockMatch?.[0].match(/^\s*version\s*=\s*"([^"]+)"/m);
  const cargoVersion = versionMatch?.[1]?.trim() ?? '';
  if (!cargoVersion) {
    throw new Error(`Missing [package].version in ${CARGO_TOML_PATH}`);
  }

  if (tauriVersion !== cargoVersion) {
    throw new Error(
      `Version mismatch between tauri.conf.json (${tauriVersion}) and Cargo.toml (${cargoVersion}).`
    );
  }

  return tauriVersion;
}

/**
 * Converts a SemVer tag/version (`v1.2.3`, `1.2.3`, `1.2.3-rc.1`, or `1.2.3.0`)
 * into a Microsoft Store compliant 4-part desktop MSIX version (`Major.Minor.Build.0`).
 */
export function toMsixFourPartVersion(rawVersion) {
  const cleaned = String(rawVersion)
    .trim()
    .replace(/^refs\/tags\//, '')
    .replace(/^v/i, '')
    .split('-')[0]
    .split('+')[0];

  const parts = cleaned.split('.');
  if (parts.length !== 3 && parts.length !== 4) {
    throw new Error(
      `Invalid version "${rawVersion}". Expected 3-part SemVer (e.g. 1.0.0) or 4-part MSIX version (e.g. 1.0.0.0).`
    );
  }

  const nums = parts.map((segment) => {
    if (!/^\d+$/.test(segment)) {
      throw new Error(`Non-numeric version segment "${segment}" in "${rawVersion}".`);
    }
    const n = Number.parseInt(segment, 10);
    if (n < 0 || n > 65535) {
      throw new Error(`MSIX version segment ${n} out of range (0..65535) in "${rawVersion}".`);
    }
    return n;
  });

  // Microsoft Partner Center requires the 4th segment (Revision) to be 0 for Store submissions
  if (nums.length === 4 && nums[3] !== 0) {
    throw new Error(
      `Microsoft Store MSIX packages require the 4th version segment to be 0 (got "${rawVersion}").`
    );
  }

  return `${nums[0]}.${nums[1]}.${nums[2]}.0`;
}

function validatePartnerCenterIdentity({ identityName, publisher, publisherDisplayName }) {
  const missing = [];
  if (!identityName) missing.push('MSIX_IDENTITY_NAME');
  if (!publisher) missing.push('MSIX_PUBLISHER');
  if (!publisherDisplayName) missing.push('MSIX_PUBLISHER_DISPLAY_NAME');

  if (missing.length > 0) {
    throw new Error(
      `Missing required Microsoft Partner Center secret(s): ${missing.join(', ')}. ` +
        'Configure them in GitHub Repository Settings -> Secrets and variables -> Actions (see README.md).'
    );
  }

  if (!/^[A-Za-z0-9.-]{3,50}$/.test(identityName)) {
    throw new Error(
      `Invalid MSIX_IDENTITY_NAME "${identityName}": MSIX Identity/@Name must be 3..50 chars containing only ASCII letters, digits, '.', or '-'.`
    );
  }

  if (!/^CN\s*=/i.test(publisher)) {
    throw new Error(
      `Invalid MSIX_PUBLISHER "${publisher}": MSIX Identity/@Publisher must be a Distinguished Name starting with "CN=" (copied verbatim from Partner Center).`
    );
  }

  if (publisherDisplayName.length < 1 || publisherDisplayName.length > 256) {
    throw new Error('Invalid MSIX_PUBLISHER_DISPLAY_NAME: length must be 1..256 characters.');
  }
}

function updateManifestVersionAttribute(xmlContent, msixVersion) {
  let replaced = false;
  const updated = xmlContent.replace(
    /(<Identity\b[\s\S]*?\bVersion=")([^"]*)(")/,
    (_full, prefix, _oldVer, suffix) => {
      replaced = true;
      return `${prefix}${msixVersion}${suffix}`;
    }
  );
  if (!replaced) {
    throw new Error('Could not locate <Identity ... Version="..." /> in Package.appxmanifest.');
  }
  return updated;
}

function updateManifestArchAttribute(xmlContent, arch) {
  if (!['x64', 'arm64', 'x86', 'neutral'].includes(arch)) {
    throw new Error(`Unsupported MSIX ProcessorArchitecture "${arch}".`);
  }
  return xmlContent.replace(
    /(<Identity\b[\s\S]*?\bProcessorArchitecture=")([^"]*)(")/,
    `$1${arch}$3`
  );
}

function parseArgs(argv) {
  const opts = {
    syncTemplate: false,
    stageDir: '',
    exePath: DEFAULT_EXE_PATH,
    rawVersion: '',
    arch: 'x64',
    identityName: process.env.MSIX_IDENTITY_NAME?.trim() ?? '',
    publisher: process.env.MSIX_PUBLISHER?.trim() ?? '',
    publisherDisplayName: process.env.MSIX_PUBLISHER_DISPLAY_NAME?.trim() ?? '',
    useFallbackIdentity: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--sync-template') {
      opts.syncTemplate = true;
    } else if (arg === '--stage' && argv[i + 1]) {
      opts.stageDir = path.resolve(argv[++i]);
    } else if (arg === '--exe' && argv[i + 1]) {
      opts.exePath = path.resolve(argv[++i]);
    } else if (arg === '--version' && argv[i + 1]) {
      opts.rawVersion = argv[++i];
    } else if (arg === '--arch' && argv[i + 1]) {
      opts.arch = argv[++i];
    } else if (arg === '--identity-name' && argv[i + 1]) {
      opts.identityName = argv[++i].trim();
    } else if (arg === '--publisher' && argv[i + 1]) {
      opts.publisher = argv[++i].trim();
    } else if (arg === '--publisher-display-name' && argv[i + 1]) {
      opts.publisherDisplayName = argv[++i].trim();
    } else if (arg === '--use-fallback-identity') {
      opts.useFallbackIdentity = true;
    } else {
      throw new Error(`Unknown or incomplete argument: ${arg}`);
    }
  }

  return opts;
}

function syncTemplateManifest() {
  const configSemver = readTauriAndCargoVersion();
  const msixVersion = toMsixFourPartVersion(configSemver);
  const templateXml = fs.readFileSync(TEMPLATE_MANIFEST_PATH, 'utf8');
  const syncedXml = updateManifestVersionAttribute(templateXml, msixVersion);

  fs.writeFileSync(TEMPLATE_MANIFEST_PATH, syncedXml, 'utf8');
  console.log(
    `Synchronized ${path.relative(REPO_ROOT, TEMPLATE_MANIFEST_PATH)} -> Version="${msixVersion}" (from tauri.conf.json & Cargo.toml ${configSemver})`
  );
}

function stageMsixFolder(opts) {
  const configSemver = readTauriAndCargoVersion();
  const effectiveRawVersion = opts.rawVersion || configSemver;
  const msixVersion = toMsixFourPartVersion(effectiveRawVersion);
  const configMsixVersion = toMsixFourPartVersion(configSemver);

  if (msixVersion !== configMsixVersion) {
    console.warn(
      `[notice] Using tag/CLI MSIX version ${msixVersion} (tauri.conf.json/Cargo.toml currently at ${configMsixVersion}).`
    );
  }

  let identity = {
    identityName: opts.identityName,
    publisher: opts.publisher,
    publisherDisplayName: opts.publisherDisplayName,
  };

  if (
    opts.useFallbackIdentity &&
    (!identity.identityName || !identity.publisher || !identity.publisherDisplayName)
  ) {
    console.warn(
      '[notice] Partner Center secrets not set; using fallback CI test identity (--use-fallback-identity). Do NOT upload fallback builds to Partner Center.'
    );
    identity = {
      identityName: identity.identityName || FALLBACK_DEV_IDENTITY.identityName,
      publisher: identity.publisher || FALLBACK_DEV_IDENTITY.publisher,
      publisherDisplayName:
        identity.publisherDisplayName || FALLBACK_DEV_IDENTITY.publisherDisplayName,
    };
  }

  validatePartnerCenterIdentity(identity);

  if (!fs.existsSync(opts.exePath)) {
    throw new Error(`Compiled executable not found at: ${opts.exePath}`);
  }
  if (!fs.existsSync(ASSETS_DIR)) {
    throw new Error(
      `MSIX Assets directory not found at ${ASSETS_DIR}. Run "node packaging/msix/generate-assets.mjs" first.`
    );
  }

  const requiredAssets = [
    'Square44x44Logo.png',
    'Square44x44Logo.scale-200.png',
    'Square150x150Logo.png',
    'Square150x150Logo.scale-200.png',
    'Wide310x150Logo.png',
    'Wide310x150Logo.scale-200.png',
    'StoreLogo.png',
    'StoreLogo.scale-200.png',
  ];
  for (const assetName of requiredAssets) {
    if (!fs.existsSync(path.join(ASSETS_DIR, assetName))) {
      throw new Error(`Missing required Store asset: packaging/msix/Assets/${assetName}`);
    }
  }

  // Clean and recreate staging layout
  fs.rmSync(opts.stageDir, { recursive: true, force: true });
  const stageAssetsDir = path.join(opts.stageDir, 'Assets');
  fs.mkdirSync(stageAssetsDir, { recursive: true });

  // 1. Copy compiled Tauri executable (`skinvil.exe`) + optional WebView2Loader.dll if present
  fs.copyFileSync(opts.exePath, path.join(opts.stageDir, 'skinvil.exe'));
  const optionalLoaderDll = path.join(path.dirname(opts.exePath), 'WebView2Loader.dll');
  if (fs.existsSync(optionalLoaderDll)) {
    fs.copyFileSync(optionalLoaderDll, path.join(opts.stageDir, 'WebView2Loader.dll'));
  }

  // 2. Copy all generated PNG assets
  for (const entry of fs.readdirSync(ASSETS_DIR)) {
    if (entry.toLowerCase().endsWith('.png')) {
      fs.copyFileSync(path.join(ASSETS_DIR, entry), path.join(stageAssetsDir, entry));
    }
  }

  // 3. Render Package.appxmanifest with XML-escaped Partner Center secrets and 4-part version
  let manifestXml = fs.readFileSync(TEMPLATE_MANIFEST_PATH, 'utf8');
  manifestXml = updateManifestVersionAttribute(manifestXml, msixVersion);
  manifestXml = updateManifestArchAttribute(manifestXml, opts.arch);
  manifestXml = manifestXml
    .replaceAll('__MSIX_IDENTITY_NAME__', escapeXml(identity.identityName))
    .replaceAll('__MSIX_PUBLISHER__', escapeXml(identity.publisher))
    .replaceAll('__MSIX_PUBLISHER_DISPLAY_NAME__', escapeXml(identity.publisherDisplayName));

  if (/__MSIX_[A-Z0-9_]+__/.test(manifestXml)) {
    throw new Error('Unresolved __MSIX_*__ placeholder remained in staged Package.appxmanifest.');
  }

  const stagedManifestPath = path.join(opts.stageDir, 'Package.appxmanifest');
  fs.writeFileSync(stagedManifestPath, manifestXml, 'utf8');

  console.log(`Staged MSIX layout at ${opts.stageDir}:`);
  console.log(`  Executable            : skinvil.exe`);
  console.log(`  Identity Name         : ${identity.identityName}`);
  console.log(`  Publisher             : ${identity.publisher}`);
  console.log(`  PublisherDisplayName  : ${identity.publisherDisplayName}`);
  console.log(`  Version               : ${msixVersion}`);
  console.log(`  ProcessorArchitecture : ${opts.arch}`);
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.syncTemplate && !opts.stageDir) {
    throw new Error('Specify --sync-template and/or --stage <dir>.');
  }
  if (opts.syncTemplate) {
    syncTemplateManifest();
  }
  if (opts.stageDir) {
    stageMsixFolder(opts);
  }
}
