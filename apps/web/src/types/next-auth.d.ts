import 'next-auth';

declare module 'next-auth' {
  interface User {
    tenantId: string;
    roleId: string;
    roleName: string;
  }
  interface Session {
    user: {
      id?: string;
      name?: string | null;
      email?: string | null;
      tenantId: string;
      roleId: string;
      roleName: string;
    };
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    tenantId: string;
    roleId: string;
    roleName: string;
  }
}
