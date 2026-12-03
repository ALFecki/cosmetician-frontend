import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FilterProductSchema } from '../../schemas/product.schema';
import { CatalogChoiceField, CatalogChoices, catalogChoiceGroups, catalogRanges, readCatalogBound } from './catalog-filters';

@Component({
    selector: 'app-product-filter',
    imports: [FormsModule],
    templateUrl: './product-filter.component.html',
    styleUrl: './product-filter.component.scss',
})
export class ProductFilterComponent implements OnChanges {
    @Input() initialFilters: FilterProductSchema = {};
    @Input() choices: CatalogChoices = {};
    @Output() filterChange = new EventEmitter<FilterProductSchema>();

    protected readonly groups = catalogChoiceGroups;
    protected readonly ranges = catalogRanges;
    protected filterData: FilterProductSchema = {};
    protected brandSearch = '';

    ngOnChanges(changes: SimpleChanges): void {
        if (changes['initialFilters']) this.filterData = { ...this.initialFilters };
    }

    protected options(field: CatalogChoiceField) {
        const options = this.choices[field] ?? [];
        const search = field === 'brandId' ? this.brandSearch.trim().toLowerCase() : '';
        return search ? options.filter(option => option.title.toLowerCase().includes(search)) : options;
    }

    protected toggleChoice(field: CatalogChoiceField, id: string): void {
        const selected = this.filterData[field] ?? [];
        this.filterData[field] = selected.includes(id) ? selected.filter(value => value !== id) : [...selected, id];
    }

    protected rangeError(range: (typeof catalogRanges)[number]): string {
        const lower = this.filterData[range.min];
        const upper = this.filterData[range.max];
        if ([lower, upper].some(value => value != null && readCatalogBound(String(value), range.step) === undefined)) {
            return range.step === 'any' ? 'Укажите объём от 0 мл.' : 'Укажите цену от 0 BYN, до двух знаков после запятой.';
        }
        return lower != null && upper != null && lower > upper ? 'Значение «от» должно быть меньше или равно «до».' : '';
    }

    protected applyFilters(form: HTMLFormElement): void {
        const invalidRange = this.ranges.find(range => this.rangeError(range));
        if (invalidRange) {
            const field = form.elements.namedItem(invalidRange.min);
            if (field instanceof HTMLElement) {
                const details = field.closest('details');
                if (details) details.open = true;
                field.focus();
            }
            return;
        }
        this.filterChange.emit(this.filterData);
    }

    protected resetDraft(): void {
        this.filterData = {};
        this.brandSearch = '';
    }
}
