import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ProductsComponent } from '../../shared/components/products/products.component';

@Component({
    selector: 'app-product-list',
    imports: [ProductsComponent],
    templateUrl: './product-list.component.html',
    styleUrl: './product-list.component.scss',
})
export class ProductListComponent {
    protected readonly bundlesOnly = inject(ActivatedRoute).snapshot.data['bundlesOnly'] === true;
}
