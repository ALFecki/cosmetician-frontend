import { TestBed } from '@angular/core/testing';
import { GenericTableComponent } from './generic-table.component';

describe('Generic table pagination', () => {
    it('sorts the entire list before slicing a page', () => {
        const fixture = TestBed.createComponent(GenericTableComponent);
        fixture.componentRef.setInput('data', [{ title: 'В' }, { title: 'Б' }, { title: 'А' }]);
        fixture.componentRef.setInput('columns', [{ key: 'title', title: 'Название' }]);
        fixture.componentRef.setInput('pageSize', 2);
        fixture.detectChanges();

        fixture.nativeElement.querySelector('thead th').click();
        fixture.detectChanges();
        const titles = () =>
            Array.from(fixture.nativeElement.querySelectorAll('tbody tr td:first-child') as NodeListOf<HTMLElement>, cell =>
                cell.textContent?.trim(),
            );
        expect(titles()).toEqual(['А', 'Б']);
        fixture.componentRef.setInput('page', 2);
        fixture.detectChanges();
        expect(titles()).toEqual(['В']);
    });
});
