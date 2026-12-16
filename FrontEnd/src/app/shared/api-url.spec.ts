import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { API_URL, apiUrlInterceptor } from './api-url';

describe('apiUrlInterceptor', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([apiUrlInterceptor])), provideHttpClientTesting()],
    });
  });

  it('keeps API calls on the same site when no API address was built in', () => {
    expect(API_URL).toBe('');
    TestBed.inject(HttpClient).get('/api/stats').subscribe();
    TestBed.inject(HttpTestingController).expectOne('/api/stats').flush({});
  });
});
