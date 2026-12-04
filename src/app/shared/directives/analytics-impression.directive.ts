import { DOCUMENT } from '@angular/common';
import { afterRenderEffect, Directive, ElementRef, inject, input } from '@angular/core';
import { AnalyticsImpression, AnalyticsService } from '../services/analytics.service';

@Directive({ selector: '[appAnalyticsImpression]' })
export class AnalyticsImpressionDirective {
    readonly appAnalyticsImpression = input.required<AnalyticsImpression>();
    readonly appAnalyticsImpressionEnabled = input(true);
    private readonly analytics = inject(AnalyticsService);
    private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly document = inject(DOCUMENT);
    private recorded?: string;

    constructor() {
        afterRenderEffect(onCleanup => {
            if (!this.analytics.consent() || !this.appAnalyticsImpressionEnabled()) {
                this.recorded = undefined;
                return;
            }
            const event = this.appAnalyticsImpression();
            const key = `${event.kind}:${event.context}:${event.entityId ?? ''}`;
            if (key === this.recorded || typeof IntersectionObserver === 'undefined') return;

            const element = this.element.nativeElement;
            const observer = new IntersectionObserver(entries => {
                if (this.document.hidden || !entries.some(entry => entry.isIntersecting)) return;
                this.analytics.track(event);
                this.recorded = key;
                stopObserving();
            });
            const resumeWhenVisible = () => {
                if (this.document.hidden) return;
                observer.unobserve(element);
                observer.observe(element);
            };
            const stopObserving = () => {
                observer.disconnect();
                this.document.removeEventListener('visibilitychange', resumeWhenVisible);
            };
            observer.observe(element);
            this.document.addEventListener('visibilitychange', resumeWhenVisible);
            onCleanup(stopObserving);
        });
    }
}
