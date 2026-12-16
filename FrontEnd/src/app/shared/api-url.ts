import { HttpInterceptorFn } from '@angular/common/http';

// Set when the site is built for AWS, with: ng build --define "NBN_API_URL='https://...'"
declare const NBN_API_URL: string | undefined;

/**
 * Where the API lives. Empty means the same address as the site, which is how it runs locally
 * (the dev server's proxy) and in Docker (nginx). On AWS the API has its own address.
 */
export const API_URL = (typeof NBN_API_URL === 'string' ? NBN_API_URL : '').replace(/\/+$/, '');

/** Sends calls to /api/... to the API's own address when the site was built with one. */
export const apiUrlInterceptor: HttpInterceptorFn = (req, next) =>
  next(API_URL && req.url.startsWith('/api') ? req.clone({ url: API_URL + req.url }) : req);
