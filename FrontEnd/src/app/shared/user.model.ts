export interface User {
  fullName: string;
  city: string;
  email: string;
  password: string;
}

export interface UserProfile {
  fullName: string;
  city?: string;
  email: string;
}
