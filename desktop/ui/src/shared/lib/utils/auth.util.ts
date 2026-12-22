"use server";

import { decode } from "next-auth/jwt"
import { cookies } from "next/headers"

export async function getNextAuthToken() {
    const cookiesStore = await cookies()
    const cookieName = process.env.NEXT_AUTH_SESSION_COOKIE_NAME || 'dr-amr-clinic.session-token'
    const token = cookiesStore.get(cookieName)?.value

    try {
        const jwt = await decode({
            token,
            secret: process.env.NEXTAUTH_SECRET!,
        })
        return jwt
    } catch {
        return null
    }
}
