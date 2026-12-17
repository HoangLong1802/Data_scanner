export interface MetaSession {
  accessToken: string;
  expiresAt: number;
  scopes: string[];
  userId: string;
  userName: string;
}

export interface MetaPage {
  id: string;
  name: string;
  category?: string;
  tasks: string[];
}
