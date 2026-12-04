import { Component, signal } from '@angular/core';

@Component({
    selector: 'app-delivery-zone-map',
    templateUrl: './delivery-zone-map.component.html',
    styleUrl: './delivery-zone-map.component.scss',
})
export class DeliveryZoneMapComponent {
    protected readonly expanded = signal(false);
}
