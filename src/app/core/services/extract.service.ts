import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, throwError } from 'rxjs';

import { ExtractedFields } from '../models/application.model';

@Injectable({ providedIn: 'root' })
export class ExtractService {
  private readonly http = inject(HttpClient);

  // POSTs pasted job text to /api/extract and returns the extracted fields.
  extract(text: string): Observable<ExtractedFields> {
    return this.http
      .post<ExtractedFields>('/api/extract', { text })
      .pipe(catchError((error: HttpErrorResponse) => throwError(() => new Error(readableMessage(error)))));
  }
}

// Short message for callers: the server's error text when present, else a generic fallback.
function readableMessage(error: HttpErrorResponse): string {
  const serverMessage = (error.error as { error?: unknown } | null)?.error;
  return typeof serverMessage === 'string' && serverMessage.trim() !== ''
    ? serverMessage
    : 'Could not autofill. Please try again.';
}
