import { Component, Input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BundleItem } from '../../models/product.model';

@Component({
    selector: 'app-bundle-items',
    imports: [RouterLink],
    templateUrl: './bundle-items.component.html',
    styleUrl: './bundle-items.component.scss',
})
export class BundleItemsComponent {
    @Input() heading = 'Состав набора';
    @Input() items?: BundleItem[];
    readonly componentLinkOpened = output<void>();

    followComponentLink(event: MouseEvent): void {
        if (event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
            this.componentLinkOpened.emit();
        }
    }
}
