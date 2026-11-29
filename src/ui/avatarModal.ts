// SPDX-License-Identifier: GPL-3.0-only
import {
  AVATAR_BACKGROUNDS,
  AVATAR_SHAPES,
  AVATAR_SIZES,
  AVATAR_STYLES,
  generateAvatarRgba,
  renderAvatarBackgroundRgba,
  type AvatarBackgroundId,
  type AvatarShapeId,
  type AvatarSize,
  type AvatarStyleId,
} from '../core/avatarGenerator';
import { base64ToUint8Array } from '../core/bytes';
import type { ModelType } from '../core/uvMap';
import type { StageBackgroundId } from '../core/voxelBackgrounds';
import type { WardrobeBackendClient } from '../core/wardrobeClient';
import type { I18nStore } from '../i18n/translations';
import { APP_ICON_URL, ICONS } from './icons';

export interface AvatarStudioInput {
  skinData: Uint8ClampedArray;
  skinWidth: number;
  model: ModelType;
  characterName: string;
  stageBackground: StageBackgroundId;
}

export class AvatarModal {
  public readonly root: HTMLElement;
  private readonly backend: WardrobeBackendClient;
  private readonly i18n: I18nStore;
  private readonly onToast: (msg: string) => void;

  private currentInput: AvatarStudioInput | null = null;
  private selectedStyle: AvatarStyleId = 'bust3d';
  private selectedShape: AvatarShapeId = 'rounded';
  private selectedBg: AvatarBackgroundId = 'burstCyan';
  private selectedSize: AvatarSize = 512;
  private bgSwatchesInitialized = false;

  private titleEl!: HTMLElement;
  private subtitleEl!: HTMLElement;
  private closeBtn!: HTMLButtonElement;

  private previewCanvas!: HTMLCanvasElement;
  private charBadgeEl!: HTMLElement;
  private resBadgeEl!: HTMLElement;

  private styleLabelEl!: HTMLElement;
  private styleBtns!: Record<AvatarStyleId, HTMLButtonElement>;

  private shapeLabelEl!: HTMLElement;
  private shapeBtns!: Record<AvatarShapeId, HTMLButtonElement>;

  private bgLabelEl!: HTMLElement;
  private bgSwatchBtns!: Record<
    AvatarBackgroundId,
    { btn: HTMLButtonElement; canvas: HTMLCanvasElement | null }
  >;

  private sizeLabelEl!: HTMLElement;
  private sizeBtns!: Record<AvatarSize, HTMLButtonElement>;

  private copyBtn!: HTMLButtonElement;
  private copyLabelEl!: HTMLElement;
  private downloadBtn!: HTMLButtonElement;
  private downloadLabelEl!: HTMLElement;

  constructor(
    backend: WardrobeBackendClient,
    i18n: I18nStore,
    onToast: (msg: string) => void
  ) {
    this.backend = backend;
    this.i18n = i18n;
    this.onToast = onToast;

    this.root = document.createElement('div');
    this.root.className = 'wardrobe-backdrop avatar-backdrop hidden';
    this.buildDOM();

    this.i18n.subscribe(() => this.updateLabels());
    this.updateLabels();
  }

  public get isOpen(): boolean {
    return !this.root.classList.contains('hidden');
  }

  public open(input: AvatarStudioInput): void {
    this.currentInput = input;
    if (input.stageBackground !== 'none') {
      this.selectedBg = input.stageBackground;
    }
    this.ensureBgSwatchesRendered();
    this.updateLabels();
    this.syncActiveControls();
    this.renderLivePreview();
    this.root.classList.remove('hidden');
  }

  public close(): void {
    this.root.classList.add('hidden');
  }

  private buildDOM(): void {
    const dialog = document.createElement('div');
    dialog.className = 'wardrobe-dialog avatar-dialog';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.addEventListener('click', (e) => e.stopPropagation());

    this.root.addEventListener('click', () => this.close());

    // Header
    const header = document.createElement('div');
    header.className = 'wardrobe-header';

    const identity = document.createElement('div');
    identity.className = 'wardrobe-header-identity';

    const logo = document.createElement('img');
    logo.className = 'wardrobe-brand-logo';
    logo.src = APP_ICON_URL;
    logo.alt = 'Skinvil';
    logo.draggable = false;

    const titleWrap = document.createElement('div');
    this.titleEl = document.createElement('h2');
    this.titleEl.className = 'wardrobe-title';
    this.subtitleEl = document.createElement('p');
    this.subtitleEl.className = 'wardrobe-subtitle';
    titleWrap.append(this.titleEl, this.subtitleEl);
    identity.append(logo, titleWrap);

    this.closeBtn = document.createElement('button');
    this.closeBtn.type = 'button';
    this.closeBtn.className = 'block-btn';
    this.closeBtn.addEventListener('click', () => this.close());

    header.append(identity, this.closeBtn);

    // Studio Two-Column Body
    const body = document.createElement('div');
    body.className = 'avatar-studio-body';

    // Left: Live Preview
    const previewCol = document.createElement('div');
    previewCol.className = 'avatar-preview-column';

    const checkerStage = document.createElement('div');
    checkerStage.className = 'avatar-checker-stage';

    this.previewCanvas = document.createElement('canvas');
    this.previewCanvas.width = 256;
    this.previewCanvas.height = 256;
    this.previewCanvas.className = 'avatar-preview-canvas';
    checkerStage.appendChild(this.previewCanvas);

    const previewMeta = document.createElement('div');
    previewMeta.className = 'avatar-preview-meta';

    this.charBadgeEl = document.createElement('span');
    this.charBadgeEl.className = 'avatar-char-badge';

    this.resBadgeEl = document.createElement('span');
    this.resBadgeEl.className = 'avatar-res-badge';

    previewMeta.append(this.charBadgeEl, this.resBadgeEl);
    previewCol.append(checkerStage, previewMeta);

    // Right: Customization Controls
    const controlsCol = document.createElement('div');
    controlsCol.className = 'avatar-controls-column';

    // 1. Portrait Style
    const styleGroup = document.createElement('div');
    styleGroup.className = 'avatar-control-group';
    this.styleLabelEl = document.createElement('h3');
    this.styleLabelEl.className = 'dock-section-title';

    const styleGrid = document.createElement('div');
    styleGrid.className = 'avatar-style-grid';
    this.styleBtns = {} as Record<AvatarStyleId, HTMLButtonElement>;

    for (const styleId of AVATAR_STYLES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'avatar-style-btn';
      btn.dataset.avatarStyle = styleId;
      btn.addEventListener('click', () => {
        this.selectedStyle = styleId;
        this.syncActiveControls();
        this.renderLivePreview();
      });
      this.styleBtns[styleId] = btn;
      styleGrid.appendChild(btn);
    }
    styleGroup.append(this.styleLabelEl, styleGrid);

    // 2. Frame Shape
    const shapeGroup = document.createElement('div');
    shapeGroup.className = 'avatar-control-group';
    this.shapeLabelEl = document.createElement('h3');
    this.shapeLabelEl.className = 'dock-section-title';

    const shapePill = document.createElement('div');
    shapePill.className = 'segmented-pill';
    this.shapeBtns = {} as Record<AvatarShapeId, HTMLButtonElement>;

    for (const shapeId of AVATAR_SHAPES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'seg-btn';
      btn.dataset.avatarShape = shapeId;
      btn.addEventListener('click', () => {
        this.selectedShape = shapeId;
        this.syncActiveControls();
        this.renderLivePreview();
      });
      this.shapeBtns[shapeId] = btn;
      shapePill.appendChild(btn);
    }
    shapeGroup.append(this.shapeLabelEl, shapePill);

    // 3. Background Swatches (6x2 grid)
    const bgGroup = document.createElement('div');
    bgGroup.className = 'avatar-control-group';
    this.bgLabelEl = document.createElement('h3');
    this.bgLabelEl.className = 'dock-section-title';

    const bgGrid = document.createElement('div');
    bgGrid.className = 'avatar-bg-swatches-grid';
    this.bgSwatchBtns = {} as Record<
      AvatarBackgroundId,
      { btn: HTMLButtonElement; canvas: HTMLCanvasElement | null }
    >;

    for (const bgId of AVATAR_BACKGROUNDS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `avatar-bg-swatch-btn${
        bgId === 'transparent' ? ' is-transparent-swatch' : ''
      }`;
      btn.dataset.avatarBg = bgId;

      let swatchCanvas: HTMLCanvasElement | null = null;
      if (bgId !== 'transparent') {
        swatchCanvas = document.createElement('canvas');
        swatchCanvas.width = 48;
        swatchCanvas.height = 48;
        swatchCanvas.className = 'avatar-bg-swatch-canvas';
        btn.appendChild(swatchCanvas);
      }

      btn.addEventListener('click', () => {
        this.selectedBg = bgId;
        this.syncActiveControls();
        this.renderLivePreview();
      });

      this.bgSwatchBtns[bgId] = { btn, canvas: swatchCanvas };
      bgGrid.appendChild(btn);
    }
    bgGroup.append(this.bgLabelEl, bgGrid);

    // 4. Output Resolution
    const sizeGroup = document.createElement('div');
    sizeGroup.className = 'avatar-control-group';
    this.sizeLabelEl = document.createElement('h3');
    this.sizeLabelEl.className = 'dock-section-title';

    const sizePill = document.createElement('div');
    sizePill.className = 'segmented-pill';
    this.sizeBtns = {} as Record<AvatarSize, HTMLButtonElement>;

    for (const sz of AVATAR_SIZES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'seg-btn';
      btn.dataset.avatarSize = String(sz);
      btn.textContent = `${sz}×${sz}`;
      btn.addEventListener('click', () => {
        this.selectedSize = sz;
        this.syncActiveControls();
      });
      this.sizeBtns[sz] = btn;
      sizePill.appendChild(btn);
    }
    sizeGroup.append(this.sizeLabelEl, sizePill);

    controlsCol.append(styleGroup, shapeGroup, bgGroup, sizeGroup);
    body.append(previewCol, controlsCol);

    // Footer Actions
    const footer = document.createElement('div');
    footer.className = 'avatar-footer';

    this.copyBtn = document.createElement('button');
    this.copyBtn.type = 'button';
    this.copyBtn.className = 'block-btn';
    const copyIcon = document.createElement('span');
    copyIcon.className = 'btn-icon';
    copyIcon.innerHTML = ICONS.duplicate;
    this.copyLabelEl = document.createElement('span');
    this.copyBtn.append(copyIcon, this.copyLabelEl);
    this.copyBtn.addEventListener('click', () => void this.handleCopyClipboard());

    this.downloadBtn = document.createElement('button');
    this.downloadBtn.type = 'button';
    this.downloadBtn.className = 'block-btn accent-violet-avatar';
    const dlIcon = document.createElement('span');
    dlIcon.className = 'btn-icon';
    dlIcon.innerHTML = ICONS.download;
    this.downloadLabelEl = document.createElement('span');
    this.downloadBtn.append(dlIcon, this.downloadLabelEl);
    this.downloadBtn.addEventListener('click', () => void this.handleSavePng());

    footer.append(this.copyBtn, this.downloadBtn);

    dialog.append(header, body, footer);
    this.root.appendChild(dialog);
  }

  private ensureBgSwatchesRendered(): void {
    if (this.bgSwatchesInitialized) return;
    this.bgSwatchesInitialized = true;

    for (const bgId of AVATAR_BACKGROUNDS) {
      const item = this.bgSwatchBtns[bgId];
      if (!item.canvas) continue;
      const ctx = item.canvas.getContext('2d');
      if (!ctx || typeof ctx.putImageData !== 'function') continue;
      const rgba = renderAvatarBackgroundRgba(bgId, 48);
      ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), 48, 48), 0, 0);
    }
  }

  private syncActiveControls(): void {
    for (const st of AVATAR_STYLES) {
      this.styleBtns[st].classList.toggle('active', st === this.selectedStyle);
    }
    for (const sh of AVATAR_SHAPES) {
      this.shapeBtns[sh].classList.toggle('active', sh === this.selectedShape);
    }
    for (const bg of AVATAR_BACKGROUNDS) {
      this.bgSwatchBtns[bg].btn.classList.toggle('active', bg === this.selectedBg);
    }
    for (const sz of AVATAR_SIZES) {
      this.sizeBtns[sz].classList.toggle('active', sz === this.selectedSize);
    }
    this.resBadgeEl.textContent = `${this.selectedSize} × ${this.selectedSize} PNG`;
  }

  private renderLivePreview(): void {
    if (!this.currentInput) return;
    const previewSize = 256;
    const rgba = generateAvatarRgba({
      skinData: this.currentInput.skinData,
      skinWidth: this.currentInput.skinWidth,
      model: this.currentInput.model,
      style: this.selectedStyle,
      background: this.selectedBg,
      shape: this.selectedShape,
      size: previewSize,
    });

    const ctx = this.previewCanvas.getContext('2d');
    if (ctx && typeof ctx.putImageData === 'function') {
      ctx.putImageData(
        new ImageData(new Uint8ClampedArray(rgba), previewSize, previewSize),
        0,
        0
      );
    }
    this.charBadgeEl.textContent =
      this.currentInput.characterName.trim() || 'Skinvil Hero';
  }

  private async renderFullResCanvasAndBytes(): Promise<{
    canvas: HTMLCanvasElement;
    bytes: Uint8Array;
  }> {
    if (!this.currentInput) {
      throw new Error('No active character loaded');
    }
    const sz = this.selectedSize;
    const rgba = generateAvatarRgba({
      skinData: this.currentInput.skinData,
      skinWidth: this.currentInput.skinWidth,
      model: this.currentInput.model,
      style: this.selectedStyle,
      background: this.selectedBg,
      shape: this.selectedShape,
      size: sz,
    });

    const outCanvas = document.createElement('canvas');
    outCanvas.width = sz;
    outCanvas.height = sz;
    const ctx = outCanvas.getContext('2d');
    if (ctx && typeof ctx.putImageData === 'function') {
      ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), sz, sz), 0, 0);
    }

    const blob =
      typeof outCanvas.toBlob === 'function'
        ? await new Promise<Blob | null>((resolve) =>
            outCanvas.toBlob((b) => resolve(b), 'image/png')
          )
        : null;

    if (blob) {
      return { canvas: outCanvas, bytes: new Uint8Array(await blob.arrayBuffer()) };
    }

    const dataUrl = outCanvas.toDataURL('image/png');
    if (dataUrl.startsWith('data:image/png;base64,')) {
      return { canvas: outCanvas, bytes: base64ToUint8Array(dataUrl) };
    }

    return { canvas: outCanvas, bytes: new Uint8Array(rgba.buffer.slice(0)) };
  }

  private async handleCopyClipboard(): Promise<void> {
    try {
      const { canvas } = await this.renderFullResCanvasAndBytes();
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (
        blob &&
        typeof navigator !== 'undefined' &&
        navigator.clipboard?.write &&
        typeof ClipboardItem !== 'undefined'
      ) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        this.onToast(this.i18n.t.avatarCopiedToast);
      } else {
        await this.handleSavePng();
      }
    } catch {
      await this.handleSavePng();
    }
  }

  private async handleSavePng(): Promise<void> {
    if (!this.currentInput) return;
    try {
      const { bytes } = await this.renderFullResCanvasAndBytes();
      const saved = await this.backend.saveAvatarPngWithDialog(
        this.currentInput.characterName,
        this.selectedSize,
        bytes
      );
      if (saved) {
        this.onToast(`${this.i18n.t.avatarSavedToast} ${saved}`);
      }
    } catch (err) {
      this.onToast(String(err));
    }
  }

  private updateLabels(): void {
    const t = this.i18n.t;
    this.titleEl.textContent = t.avatarModalTitle;
    this.subtitleEl.textContent = t.avatarModalSubtitle;
    this.closeBtn.textContent = t.closeBtn;

    this.styleLabelEl.textContent = t.avatarStyleLabel;
    for (const st of AVATAR_STYLES) {
      this.styleBtns[st].textContent = t.avatarStyles[st];
    }

    this.shapeLabelEl.textContent = t.avatarShapeLabel;
    for (const sh of AVATAR_SHAPES) {
      this.shapeBtns[sh].textContent = t.avatarShapes[sh];
    }

    this.bgLabelEl.textContent = t.avatarBgLabel;
    for (const bg of AVATAR_BACKGROUNDS) {
      this.bgSwatchBtns[bg].btn.title = t.avatarBackgrounds[bg];
      this.bgSwatchBtns[bg].btn.setAttribute('aria-label', t.avatarBackgrounds[bg]);
    }

    this.sizeLabelEl.textContent = t.avatarSizeLabel;

    this.copyLabelEl.textContent = t.avatarCopyBtn;
    this.copyBtn.title = t.avatarCopyTooltip;

    this.downloadLabelEl.textContent = t.avatarDownloadBtn;
    this.downloadBtn.title = t.avatarDownloadTooltip;
  }
}
