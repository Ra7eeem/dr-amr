import { cache } from 'react';
import { getServerSession } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import type { NextAuthOptions } from "next-auth/";
import { loginAction } from './features/auth/apis/auth.action';
import { sessionMaxAge } from './shared/constant/auth.constant';

export const authOptions: NextAuthOptions = {
  providers: [
    Credentials({
      name: 'Credentials',
      credentials: {
        username: {},
        password: {},
      },
      authorize: async (credentials) => {
        if (!credentials) {
          return null;
        }
        const loginData = await loginAction({
          username: credentials.username,
          password: credentials.password,
        });
        return {
          id: loginData.user.id,
          accessToken: loginData.accessToken,
          user: loginData.user,
        };
      },
    }),
  ],
  callbacks: {
    jwt: async ({ token, user, trigger, session }) => {
      if (user) {
        token.accessToken = user.accessToken;
        token.user = user.user;
      }
      if (trigger === 'update' && session?.user) {
        token.user = {
          ...(token.user || {}),
          ...session.user,
        };
      }
      return token;
    },
    session: async ({ session, token }) => {
      session.user = token.user;
      return session;
    },
  },
  session: {
    strategy: 'jwt',
    maxAge: sessionMaxAge,
  },
  jwt: {
    maxAge: sessionMaxAge,
  },
  cookies: {
    sessionToken: {
      name: process.env.NEXT_AUTH_SESSION_COOKIE_NAME || 'dr-amr-clinic.session-token',
      options: {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: process.env.NODE_ENV === 'production' && (process.env.NEXTAUTH_URL || '').startsWith('https://'),
      },
    },
  },
  pages: {
    signIn: '/auth/login',
    error: '/auth/login',
  },
};

export const getCachedSession = cache(() => getServerSession(authOptions));
