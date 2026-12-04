import { isPlatformBrowser } from '@angular/common';
import { Component, inject, OnDestroy, OnInit, output, PLATFORM_ID } from '@angular/core';
import { Subscription } from 'rxjs';
import { BannerSlideComponent } from '../../../../shared/components/banner-slide/banner-slide.component';
import { AnalyticsImpressionDirective } from '../../../../shared/directives/analytics-impression.directive';
import { BannerModel, homeBannerId } from '../../../../shared/models/banner.model';
import { BannerService } from '../../../../shared/services/banner.service';
import { ImageUrlPipe } from '../../../../shared/utils/image-url.pipe';

@Component({
    selector: 'app-carousel',
    templateUrl: './carousel.component.html',
    styleUrls: ['./carousel.component.scss'],
    imports: [BannerSlideComponent, ImageUrlPipe, AnalyticsImpressionDirective],
})
export class CarouselComponent implements OnInit, OnDestroy {
    readonly consultation = output<void>();
    readonly homeBannerId = homeBannerId;
    slides: BannerModel[] = [];
    loading = true;
    private subscription?: Subscription;
    private platformId = inject(PLATFORM_ID);

    constructor(private bannerService: BannerService) {}

    currentIndex = 0;
    private touchStartX = 0;
    private touchStartY = 0;
    get slideCount(): number {
        return this.slides.length;
    }
    get slidePositions(): number[] {
        return Array.from({ length: this.slideCount }, (_, index) => index);
    }

    onTouchStart(event: TouchEvent): void {
        const touch = event.changedTouches[0];
        if (!touch) return;
        this.touchStartX = touch.screenX;
        this.touchStartY = touch.screenY;
    }

    onTouchEnd(event: TouchEvent): void {
        const touch = event.changedTouches[0];
        if (!touch) return;
        const horizontal = touch.screenX - this.touchStartX;
        const vertical = touch.screenY - this.touchStartY;
        if (Math.abs(horizontal) > 60 && Math.abs(horizontal) > Math.abs(vertical) * 1.3) {
            if (horizontal < 0) this.nextSlide();
            else this.prevSlide();
        }
    }
    private intervalId: number | null = null;
    isPaused = false;

    ngOnInit() {
        if (!isPlatformBrowser(this.platformId)) return;
        this.subscription = this.bannerService.getPublished().subscribe({
            next: response => {
                this.slides = response.data;
                this.loading = false;
                this.currentIndex = 0;
                this.startAutoSlide();
            },
            error: () => {
                this.slides = [];
                this.loading = false;
            },
        });
    }

    ngOnDestroy() {
        this.subscription?.unsubscribe();
        this.stopAutoSlide();
    }

    private startAutoSlide() {
        this.stopAutoSlide();
        // IMPORTANT TODO: enable auto slide
        // this.intervalId = window.setInterval(() => {
        //     if (!this.isPaused) {
        //         this.nextSlide();
        //     }
        // }, 5000);
    }

    private stopAutoSlide() {
        if (this.intervalId !== null) {
            clearInterval(this.intervalId);
            this.intervalId = null;
        }
    }

    prevSlide() {
        this.currentIndex = this.currentIndex === 0 ? this.slideCount - 1 : this.currentIndex - 1;
    }

    nextSlide() {
        this.currentIndex = this.currentIndex === this.slideCount - 1 ? 0 : this.currentIndex + 1;
    }

    getPreviousIndex(): number {
        return this.currentIndex === 0 ? this.slideCount - 1 : this.currentIndex - 1;
    }

    goToSlide(index: number) {
        if (index >= 0 && index < this.slideCount) this.currentIndex = index;
    }

    pauseCarousel() {
        this.isPaused = true;
    }

    resumeCarousel() {
        this.isPaused = false;
    }
}
