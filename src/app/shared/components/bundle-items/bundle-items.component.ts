import { Component, inject, Input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AnalyticsImpressionDirective } from '../../directives/analytics-impression.directive';
import { BundleItem } from '../../models/product.model';

import { AnalyticsService } from '../../services/analytics.service';

@Component({
    selector: 'app-bundle-items',
    imports: [RouterLink, AnalyticsImpressionDirective],
    templateUrl: './bundle-items.component.html',
    styleUrl: './bundle-items.component.scss',
})
export class BundleItemsComponent {
    private readonly analytics = inject(AnalyticsService);
    @Input() heading = 'Состав набора';
    @Input() items?: BundleItem[];
    readonly componentLinkOpened = output<void>();

    followComponentLink(event: MouseEvent, productId: string): void {
        this.analytics.track({ kind: 'content_click', context: 'bundle_product', entityId: productId });
        if (event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
            this.componentLinkOpened.emit();
        }
    }
}
