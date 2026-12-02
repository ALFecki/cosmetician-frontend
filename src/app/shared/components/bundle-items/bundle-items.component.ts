import { DecimalPipe } from '@angular/common';
import { Component, Input } from '@angular/core';
import { BundleItem } from '../../models/product.model';
import { BundleComparison } from '../../utils/bundle.utils';

@Component({
    selector: 'app-bundle-items',
    imports: [DecimalPipe],
    templateUrl: './bundle-items.component.html',
    styleUrl: './bundle-items.component.scss',
})
export class BundleItemsComponent {
    @Input() heading = 'Состав набора';
    @Input() items?: BundleItem[];
    @Input() comparison?: BundleComparison;
}
