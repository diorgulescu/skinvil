// SPDX-License-Identifier: GPL-3.0-only
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import rawManifestXml from '../../packaging/msix/Package.appxmanifest?raw';
import rawTauriConf from '../../src-tauri/tauri.conf.json?raw';
import rawCargoToml from '../../src-tauri/Cargo.toml?raw';
import rawReleaseMsixYml from '../../.github/workflows/release-msix.yml?raw';
import rawPrivacyMd from '../../PRIVACY.md?raw';

import square44Inline from '../../packaging/msix/Assets/Square44x44Logo.png?inline';
import square44Scale200Inline from '../../packaging/msix/Assets/Square44x44Logo.scale-200.png?inline';
import square150Inline from '../../packaging/msix/Assets/Square150x150Logo.png?inline';
import square150Scale200Inline from '../../packaging/msix/Assets/Square150x150Logo.scale-200.png?inline';
import wide310Inline from '../../packaging/msix/Assets/Wide310x150Logo.png?inline';
import wide310Scale200Inline from '../../packaging/msix/Assets/Wide310x150Logo.scale-200.png?inline';
import storeLogoInline from '../../packaging/msix/Assets/StoreLogo.png?inline';
import storeLogoScale200Inline from '../../packaging/msix/Assets/StoreLogo.scale-200.png?inline';

function decodeDataUrlPngDimensions(dataUrl: string): { width: number; height: number } {
  const prefix = 'data:image/png;base64,';
  expect(dataUrl.startsWith(prefix)).toBe(true);
  const bin = atob(dataUrl.slice(prefix.length));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < sig.length; i += 1) {
    expect(bytes[i]).toBe(sig[i]);
  }
  const ihdrTag = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
  expect(ihdrTag).toBe('IHDR');
  const view = new DataView(bytes.buffer);
  return {
    width: view.getUint32(16, false),
    height: view.getUint32(20, false),
  };
}

describe('Microsoft Store MSIX Packaging Structure', () => {
  it('keeps Package.appxmanifest valid XML, offline-only (runFullTrust), and synced with tauri.conf.json & Cargo.toml', () => {
    // XML 1.0 forbids `--` inside <!-- ... --> comments
    const comments = [...rawManifestXml.matchAll(/<!--([\s\S]*?)-->/g)];
    for (const match of comments) {
      expect(match[1]).not.toContain('--');
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(rawManifestXml, 'application/xml');
    expect(doc.querySelector('parsererror')).toBeNull();

    // Partner Center placeholders
    const identity = doc.getElementsByTagName('Identity')[0];
    expect(identity?.getAttribute('Name')).toBe('__MSIX_IDENTITY_NAME__');
    expect(identity?.getAttribute('Publisher')).toBe('__MSIX_PUBLISHER__');
    expect(identity?.getAttribute('ProcessorArchitecture')).toBe('x64');

    const tauriConf = JSON.parse(rawTauriConf) as { version: string };
    expect(rawCargoToml).toContain(`version = "${tauriConf.version}"`);
    expect(identity?.getAttribute('Version')).toBe(`${tauriConf.version}.0`);

    const pubDisplay = doc.getElementsByTagName('PublisherDisplayName')[0];
    expect(pubDisplay?.textContent).toBe('__MSIX_PUBLISHER_DISPLAY_NAME__');

    // Offline privacy guarantee: only runFullTrust capability, zero internetClient/network capabilities
    const capabilities = [
      ...Array.from(doc.getElementsByTagName('Capability')),
      ...Array.from(doc.getElementsByTagName('rescap:Capability')),
    ];
    const uniqueNames = [...new Set(capabilities.map((el) => el.getAttribute('Name')))];
    expect(uniqueNames).toEqual(['runFullTrust']);
  });

  it('provides all required Microsoft Store 100% and scale-200 (@2x) PNG visual assets with exact dimensions', () => {
    const expectedAssets: Array<[string, number, number]> = [
      [square44Inline, 44, 44],
      [square44Scale200Inline, 88, 88],
      [square150Inline, 150, 150],
      [square150Scale200Inline, 300, 300],
      [wide310Inline, 310, 150],
      [wide310Scale200Inline, 620, 300],
      [storeLogoInline, 50, 50],
      [storeLogoScale200Inline, 100, 100],
    ];

    for (const [inlineDataUrl, expectedWidth, expectedHeight] of expectedAssets) {
      expect(decodeDataUrlPngDimensions(inlineDataUrl)).toEqual({
        width: expectedWidth,
        height: expectedHeight,
      });
    }
  });

  it('includes bilingual PRIVACY.md and release-msix.yml referencing setup-WinAppCli and winapp pack', () => {
    expect(rawPrivacyMd).toContain('English — Privacy Policy');
    expect(rawPrivacyMd).toContain('Română — Politica de Confidențialitate');
    expect(rawReleaseMsixYml).toContain('microsoft/setup-WinAppCli');
    expect(rawReleaseMsixYml).toContain('npm run tauri build -- --no-bundle');
    expect(rawReleaseMsixYml).toContain('winapp pack');
  });
});
