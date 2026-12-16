export interface Note {
  _id: string;
  title: string;
  author: string;
  subject?: string;
  price: number | null;
  uploaderName?: string;
  uploaderEmail?: string;
  uploadedOn?: string;
  lastModified?: string;
}
