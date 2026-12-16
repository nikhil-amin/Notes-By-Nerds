import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Note } from '../shared/note.model';
import { NoteService } from '../shared/note.service';

@Component({
  selector: 'app-notes',
  imports: [FormsModule],
  templateUrl: './notes.component.html',
  styleUrl: './notes.component.css',
})
export class NotesComponent implements OnInit {
  private readonly noteService = inject(NoteService);

  protected readonly notes = signal<Note[]>([]);
  protected readonly loading = signal(true);
  protected readonly search = signal('');
  protected readonly filtered = computed(() => {
    const term = this.search().trim().toLowerCase();
    if (!term) return this.notes();
    return this.notes().filter(
      (note) => note.title.toLowerCase().includes(term) || note.author.toLowerCase().includes(term),
    );
  });

  ngOnInit() {
    this.noteService.getNoteList().subscribe({
      next: (notes) => {
        this.notes.set(notes);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
