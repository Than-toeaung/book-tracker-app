export type Bindings = {
  DB: D1Database;
  JWT_SECRET: string;
};

export type AuthUser = {
  sub: string;
  username: string;
  displayName: string;
};

export type Variables = {
  user: AuthUser;
};

export type AppEnv = {
  Bindings: Bindings;
  Variables: Variables;
};