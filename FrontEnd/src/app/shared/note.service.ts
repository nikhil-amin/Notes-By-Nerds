import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';

import { Note } from './note.model';

export interface NoteInput {
  title: string;
  author: string;
  subject: string;
  price: number | null;
}

export interface Stats {
  students: number;
  notes: number;
}

@Injectable({ providedIn: 'root' })
export class NoteService {
  private readonly http = inject(HttpClient);
  private readonly baseURL = '/api/notes';

  getNoteList() {
    return this.http.get<Note[]>(this.baseURL);
  }

  getMyNotes() {
    return this.http.get<Note[]>(`${this.baseURL}/mine`);
  }

  postNote(note: NoteInput) {
    return this.http.post<Note>(this.baseURL, note);
  }

  putNote(id: string, note: NoteInput) {
    return this.http.put<Note>(`${this.baseURL}/${id}`, note);
  }

  deleteNote(id: string) {
    return this.http.delete<Note>(`${this.baseURL}/${id}`);
  }

  getStats() {
    return this.http.get<Stats>('/api/stats');
  }
}
