import { Component, computed, input } from '@angular/core';
import { DatePipe } from '@angular/common';

import { Note } from '../note.model';

/** Six divider-tab colours. A subject always gets the same one. */
const TAB_TONES = ['blue', 'coral', 'violet', 'teal', 'amber', 'pink'] as const;

export function subjectTone(subject: string | undefined): string {
  const key = (subject ?? '').trim().toLowerCase();
  if (!key) return 'plain';
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TAB_TONES[hash % TAB_TONES.length];
}

@Component({
  selector: 'app-note-card',
  imports: [DatePipe],
  templateUrl: './note-card.component.html',
  styleUrl: './note-card.component.css',
})
export class NoteCardComponent {
  readonly note = input.required<Note>();

  protected readonly subject = computed(() => this.note().subject?.trim() || 'General');
  protected readonly tone = computed(() => subjectTone(this.note().subject));
  protected readonly sellerFirstName = computed(() => (this.note().uploaderName ?? '').split(' ')[0] || 'seller');
  protected readonly mailto = computed(() => {
    const note = this.note();
    const subject = encodeURIComponent(`Notes By Nerds: ${note.title}`);
    return `mailto:${note.uploaderEmail}?subject=${subject}`;
  });
}
