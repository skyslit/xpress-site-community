import { kebabCase } from 'case-anything';
import { getDb } from '../../db';
import { isReservedKeyword } from '../../data/reserved-keywords';

function generateNumericCode(length: number = 4): string {
    const chars = '0123456789';
    let code = '';
    for (let i = 0; i < length; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
}

export async function createCompanySlug(companyName: string): Promise<string> {
    const baseSlug = kebabCase(companyName);

    if (isReservedKeyword(baseSlug)) {
        const maxAttempts = 100;
        let attempts = 0;

        while (attempts < maxAttempts) {
            const code = generateNumericCode(4);
            const slug = `${baseSlug}-${code}`;

            const existingSite = await getDb().collection('sites').findOne({ slug });
            if (!existingSite) {
                return slug;
            }
            attempts++;
        }

        throw new Error('Unable to generate unique slug for reserved keyword after maximum attempts');
    }

    let slug = baseSlug;
    let counter = 1;

    while (true) {
        const existingSite = await getDb().collection('sites').findOne({ slug });
        if (!existingSite) {
            break;
        }
        slug = `${baseSlug}-${counter}`;
        counter++;
    }

    return slug;
}
