import { DecimalPipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { BundleComparison } from '../../utils/bundle.utils';

@Component({
    selector: 'app-bundle-comparison',
    imports: [DecimalPipe],
    template: `
        @let price = comparison();
        <dl class="bundle-comparison">
            <div>
                <dt>По отдельности</dt>
                <dd>{{ price.separateCents / 100 | number: '1.2-2' }} р.</dd>
            </div>
            <div class="bundle-savings">
                <dt>Выгода</dt>
                <dd>{{ price.savingsCents / 100 | number: '1.2-2' }} р.</dd>
            </div>
        </dl>
    `,
    styles: `
        .bundle-comparison {
            margin: 0.55rem 0 0;
            max-inline-size: 15rem;
            color: var(--sf-muted, #6c625b);
            font-size: 0.875rem;
            font-variant-numeric: tabular-nums;
        }

        .bundle-comparison div {
            display: flex;
            flex-wrap: wrap;
            justify-content: space-between;
            gap: 0 0.65rem;
        }

        dt {
            font-weight: inherit;
        }

        dd {
            margin: 0;
            white-space: nowrap;
        }

        .bundle-savings {
            color: var(--sf-rose, #8e4659);
            font-weight: 600;
        }
    `,
})
export class BundleComparisonComponent {
    readonly comparison = input.required<BundleComparison>();
}
