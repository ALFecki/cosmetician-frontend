import { environment } from '../../../environments/environment';
import { Component } from '@angular/core';
import { RouterModule } from '@angular/router';
import { IconsModule } from '../../shared/base/icons/icons.module';
import { DeliveryZoneMapComponent } from '../../shared/components/delivery-zone-map/delivery-zone-map.component';

@Component({
    selector: 'app-delivery-payment',
    imports: [RouterModule, IconsModule, DeliveryZoneMapComponent],
    templateUrl: './delivery-payment.component.html',
    styleUrl: './delivery-payment.component.scss',
})
export class DeliveryPaymentComponent {
    publicOfferUrl = environment.public_offer_url;
    personalDataUrl = environment.personal_data_url;
    receiptExampleUrl = environment.receipt_example_url;
}
