import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';

import { NoteInput, NoteService } from '../shared/note.service';
import { Note } from '../shared/note.model';
import { UserService } from '../shared/user.service';
import { UserProfile } from '../shared/user.model';

type Tab = 'addnotes' | 'yournotes';

const COMMON_SUBJECTS = [
  'Algorithms',
  'Computer Networks',
  'Data Structures',
  'DBMS',
  'Maths',
  'Operating Systems',
  'Physics',
  'Chemistry',
];

@Component({
  selector: 'app-control-panel',
  imports: [FormsModule],
  templateUrl: './control-panel.component.html',
  styleUrl: './control-panel.component.css',
})
export class ControlPanelComponent implements OnInit {
  private readonly noteService = inject(NoteService);
  private readonly userService = inject(UserService);
  private readonly route = inject(ActivatedRoute);

  protected readonly activeTab = signal<Tab>('yournotes');
  protected readonly notes = signal<Note[]>([]);
  protected readonly userDetails = signal<UserProfile | null>(null);
  protected readonly notification = signal('');
  protected readonly errorMessages = signal<string[]>([]);

  /** Common subjects, plus the ones this user has used before. */
  protected readonly subjectSuggestions = computed(() => {
    const own = this.notes().map((note) => note.subject?.trim() ?? '').filter(Boolean);
    return [...new Set([...own, ...COMMON_SUBJECTS])];
  });

  /** The note being edited, or null when adding a new one. */
  protected editingId: string | null = null;
  protected model: NoteInput = this.emptyNote();

  ngOnInit() {
    // The "List notes" buttons link here with ?tab=add.
    this.route.queryParamMap.subscribe((params) => {
      if (params.get('tab') === 'add') this.activeTab.set('addnotes');
    });
    this.refreshNoteList();
    this.userService.getUserProfile().subscribe({
      next: (res) => this.userDetails.set(res.user),
    });
  }

  private emptyNote(): NoteInput {
    return { title: '', author: '', subject: '', price: null };
  }

  private notify(message: string) {
    this.notification.set(message);
    setTimeout(() => this.notification.set(''), 3000);
  }

  private showErrors(err: { error?: unknown }) {
    this.errorMessages.set(
      Array.isArray(err.error)
        ? (err.error as string[])
        : [(err.error as { message?: string })?.message ?? 'Something went wrong. Please try again.'],
    );
  }

  switchTab(tab: Tab) {
    this.activeTab.set(tab);
  }

  resetForm(form?: NgForm) {
    form?.resetForm();
    this.model = this.emptyNote();
    this.editingId = null;
    this.errorMessages.set([]);
  }

  refreshNoteList() {
    this.noteService.getMyNotes().subscribe({
      next: (notes) => this.notes.set(notes),
    });
  }

  onSubmit(form: NgForm) {
    if (form.invalid) return;
    const request = this.editingId
      ? this.noteService.putNote(this.editingId, this.model)
      : this.noteService.postNote(this.model);
    const message = this.editingId ? 'Notes Updated Successfully!' : 'New Notes Added Successfully!';

    request.subscribe({
      next: () => {
        this.resetForm(form);
        this.refreshNoteList();
        this.activeTab.set('yournotes');
        this.notify(message);
      },
      error: (err) => this.showErrors(err),
    });
  }

  onEdit(note: Note) {
    this.editingId = note._id;
    this.model = { title: note.title, author: note.author, subject: note.subject ?? '', price: note.price };
    this.errorMessages.set([]);
    this.activeTab.set('addnotes');
  }

  onDelete(note: Note) {
    if (!confirm(`Are you sure you want to delete "${note.title}"?`)) return;
    this.noteService.deleteNote(note._id).subscribe({
      next: () => {
        if (this.editingId === note._id) this.resetForm();
        this.refreshNoteList();
        this.notify('Notes Deleted Successfully!');
      },
      error: (err) => this.showErrors(err),
    });
  }
}
