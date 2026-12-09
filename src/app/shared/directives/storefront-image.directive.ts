import { afterNextRender, computed, Directive, ElementRef, inject, input, signal } from '@angular/core';
import { environment } from '../../../environments/environment';

const renditionWidths = [480, 960, 1440] as const;
const managedAsset = /^(assets\/images\/)(carousel[1-5]\.jpg|hero-still-life\.jpg|owner\/portrait1\.jpg)$/;
const uploadedImage = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}\.(?:jpe?g|png|webp)$/;

export function storefrontRendition(url: string, width: 48 | (typeof renditionWidths)[number]): string | null {
    const staticImage = managedAsset.exec(url);
    if (staticImage) return `${staticImage[1]}responsive/${width}/${staticImage[2]}.webp`;
    const prefix = `${environment.server_url}/images/`;
    if (!url.startsWith(prefix)) return null;
    const name = url.slice(prefix.length);
    if (!uploadedImage.test(name)) return null;
    return `${prefix}renditions-v1/${width}/${name}.webp`;
}

@Directive({
    selector: 'img[appStorefrontImage]',
    host: {
        '[attr.sizes]': 'sources() ? imageSizes() : null',
        '[attr.srcset]': 'sources()',
        '[attr.src]': 'source()',
        '[style.background-image]': 'preview()',
        '(error)': 'restoreOriginal()',
        '(load)': 'imageLoaded()',
    },
})
export class StorefrontImageDirective {
    readonly original = input.required<string>({ alias: 'appStorefrontImage' });
    readonly imageSizes = input('100vw');
    readonly imagePreview = input(false);
    readonly imageOptimized = input(true);
    readonly imagePlaceholder = input<string | null>(null);

    private readonly image = inject<ElementRef<HTMLImageElement>>(ElementRef).nativeElement;
    private readonly loaded = signal('');
    private readonly failedVariant = signal('');
    private readonly failedOriginal = signal('');
    private readonly useRendition = computed(() => this.imageOptimized() && this.failedVariant() !== this.original());

    protected readonly sources = computed(() => {
        if (!this.useRendition() || !storefrontRendition(this.original(), 480)) return null;
        return renditionWidths.map(width => `${storefrontRendition(this.original(), width)} ${width}w`).join(', ');
    });

    protected readonly source = computed(() => {
        const original = this.original();
        if (this.failedOriginal() === original) return this.imagePlaceholder() ?? original;
        return (this.useRendition() && storefrontRendition(original, 480)) || original;
    });

    protected readonly preview = computed(() => {
        const url =
            this.imageOptimized() && this.imagePreview() && this.loaded() !== this.original() && storefrontRendition(this.original(), 48);
        return url ? `url("${url}")` : null;
    });

    constructor() {
        afterNextRender(() => {
            if (!this.image.complete || !this.image.currentSrc) return;
            if (this.image.naturalWidth) this.imageLoaded();
            else this.restoreOriginal();
        });
    }

    protected imageLoaded(): void {
        this.loaded.set(this.original());
    }

    protected restoreOriginal(): void {
        if (this.sources()) this.failedVariant.set(this.original());
        else this.failedOriginal.set(this.original());
    }
}
