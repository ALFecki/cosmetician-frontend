import { TestBed } from '@angular/core/testing';
import { DeliveryPaymentComponent } from '../../../features/delivery-payment/delivery-payment.component';
import { provideRouter } from '@angular/router';

it('loads the courier zone map only after the visitor opens it', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(DeliveryPaymentComponent);
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    const button: HTMLButtonElement | null = page.querySelector('app-delivery-zone-map button');

    expect(button?.textContent?.trim()).toBe('Показать зону доставки');
    expect(button?.getAttribute('aria-expanded')).toBe('false');
    expect(page.querySelector('app-delivery-zone-map img')).toBeNull();

    button?.click();
    fixture.detectChanges();
    expect(button?.getAttribute('aria-expanded')).toBe('true');
    const map = page.querySelector('app-delivery-zone-map img');
    expect(map?.getAttribute('src')).toBe('/delivery-zone.svg');
    expect(map?.getAttribute('alt')).toContain('МКАД');

    button?.click();
    fixture.detectChanges();
    expect(button?.getAttribute('aria-expanded')).toBe('false');
    expect(page.querySelector('app-delivery-zone-map img')).toBeNull();
});
