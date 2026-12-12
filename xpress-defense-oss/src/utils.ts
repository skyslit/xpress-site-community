export type NormalizedEmail = {
    originalEmail: string
    email: string
    privilegeRequested: boolean
    privilege: 'standard'
    doNotSendOTP: boolean
}

export function normalizeEmail(__email: string): NormalizedEmail {
    const originalEmail = __email;
    const email = __email.trim().toLowerCase();

    return {
        email,
        originalEmail,
        privilegeRequested: false,
        privilege: 'standard',
        doNotSendOTP: false,
    }
}
