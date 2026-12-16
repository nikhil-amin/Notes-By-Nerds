import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { NotesComponent } from './notes.component';

describe('NotesComponent', () => {
  it('lists notes from the API and filters them by search', async () => {
    TestBed.configureTestingModule({
      imports: [NotesComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(NotesComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    http.expectOne('/api/notes').flush([
      { _id: '1', title: 'Database Systems', author: 'Navathe', price: 150, uploaderEmail: 'a@example.com' },
      { _id: '2', title: 'Operating Systems', author: 'Galvin', price: 0, uploaderEmail: 'b@example.com' },
    ]);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('.notes-card').length).toBe(2);
    expect(el.textContent).toContain('Free');

    (fixture.componentInstance as unknown as { search: { set(v: string): void } }).search.set('galvin');
    fixture.detectChanges();
    expect(el.querySelectorAll('.notes-card').length).toBe(1);
    expect(el.querySelector('.notes-title')?.textContent).toContain('Operating Systems');
    http.verify();
  });
});
