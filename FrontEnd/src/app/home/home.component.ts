import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Note } from '../shared/note.model';
import { NoteService, Stats } from '../shared/note.service';
import { UserService } from '../shared/user.service';
import { NoteCardComponent } from '../shared/note-card/note-card.component';

@Component({
  selector: 'app-home',
  imports: [RouterLink, NoteCardComponent],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
})
export class HomeComponent implements OnInit {
  private readonly noteService = inject(NoteService);
  protected readonly loggedIn = inject(UserService).loggedIn;

  protected readonly stats = signal<Stats | null>(null);
  protected readonly notes = signal<Note[]>([]);
  protected readonly recent = computed(() => this.notes().slice(0, 4));

  ngOnInit() {
    this.noteService.getStats().subscribe({
      next: (stats) => this.stats.set(stats),
      error: () => this.stats.set(null),
    });
    this.noteService.getNoteList().subscribe({
      next: (notes) => this.notes.set(notes),
      error: () => this.notes.set([]),
    });
  }
}
