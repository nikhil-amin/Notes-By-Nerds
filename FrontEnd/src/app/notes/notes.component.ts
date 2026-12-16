import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { Note } from '../shared/note.model';
import { NoteService } from '../shared/note.service';
import { UserService } from '../shared/user.service';
import { NoteCardComponent } from '../shared/note-card/note-card.component';

@Component({
  selector: 'app-notes',
  imports: [FormsModule, RouterLink, NoteCardComponent],
  templateUrl: './notes.component.html',
  styleUrl: './notes.component.css',
})
export class NotesComponent implements OnInit {
  private readonly noteService = inject(NoteService);
  protected readonly loggedIn = inject(UserService).loggedIn;

  protected readonly notes = signal<Note[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly search = signal('');
  protected readonly subject = signal<string | null>(null);
  protected readonly freeOnly = signal(false);

  /** Subjects that have at least one listing, most common first. */
  protected readonly subjects = computed(() => {
    const counts = new Map<string, number>();
    for (const note of this.notes()) {
      const name = note.subject?.trim();
      if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name]) => name);
  });

  protected readonly filtered = computed(() => {
    const term = this.search().trim().toLowerCase();
    const subject = this.subject()?.toLowerCase();
    return this.notes().filter((note) => {
      if (subject && note.subject?.trim().toLowerCase() !== subject) return false;
      if (this.freeOnly() && note.price) return false;
      if (!term) return true;
      return [note.title, note.author, note.subject ?? ''].some((text) => text.toLowerCase().includes(term));
    });
  });

  protected readonly filtering = computed(() => !!this.search().trim() || !!this.subject() || this.freeOnly());

  ngOnInit() {
    this.noteService.getNoteList().subscribe({
      next: (notes) => {
        this.notes.set(notes);
        this.loading.set(false);
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }

  toggleSubject(name: string) {
    this.subject.update((current) => (current === name ? null : name));
  }

  clearFilters() {
    this.search.set('');
    this.subject.set(null);
    this.freeOnly.set(false);
  }
}
