import { NgStyle, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { StorefrontImageDirective } from '../../directives/storefront-image.directive';
import { BannerModel, BannerTextStyle, homeBannerId } from '../../models/banner.model';
import { AnalyticsService } from '../../services/analytics.service';
import { ImageUrlPipe } from '../../utils/image-url.pipe';

function textStyle(style?: BannerTextStyle) {
    return {
        '--banner-text-color': style?.color ?? null,
        '--banner-text-weight': style?.weight ?? null,
        '--banner-text-style': style?.italic === undefined ? null : style.italic ? 'italic' : 'normal',
        '--banner-text-line-height': style?.lineHeight ?? null,
    };
}

@Component({
    selector: 'app-banner-slide',
    templateUrl: './banner-slide.component.html',
    styleUrl: './banner-slide.component.scss',
    imports: [NgStyle, NgTemplateOutlet, RouterLink, ImageUrlPipe, StorefrontImageDirective],
    host: { '[class.banner-preview]': '!!previewDevice()' },
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BannerSlideComponent {
    readonly banner = input.required<BannerModel>();
    readonly first = input(false);
    readonly previewDevice = input<'phone' | 'desktop'>();
    readonly previewImage = input<string | null>(null);
    readonly consultation = output<void>();

    private readonly router = inject(Router);

    protected trackClick(): void {
        if (!this.previewDevice()) this.analytics.track({ kind: 'content_click', context: 'banner', entityId: this.banner().id });
    }

    private readonly analytics = inject(AnalyticsService);

    protected readonly welcome = computed(() => this.banner().id === homeBannerId);
    protected readonly titleLines = computed(() => this.banner().title.split('\n'));
    protected readonly catalogLink = computed(() => {
        const link = this.banner().buttonLink;
        return this.welcome() && !this.previewDevice() && /^\/products(?:[?#]|$)/.test(link) ? this.router.parseUrl(link) : null;
    });
    protected readonly styles = computed(() => {
        const typography = this.banner().typography;
        return {
            title: textStyle(typography?.title),
            subtitle: textStyle(typography?.subtitle),
            button: textStyle(typography?.button),
        };
    });
}
