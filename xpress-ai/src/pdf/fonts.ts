import path from 'path';
import type { TFontDictionary } from 'pdfmake/interfaces';

// Fonts ship with the @expo-google-fonts packages (plain TTF files, OFL licensed).
function fontPackageDir(pkg: string): string {
    return path.dirname(require.resolve(`@expo-google-fonts/${pkg}/package.json`));
}

function font(pkg: string, weightDir: string, file: string): string {
    return path.join(fontPackageDir(pkg), weightDir, file);
}

/** Root folder of the font packages: the only local paths pdfmake may read. */
export const FONT_ROOT = path.dirname(fontPackageDir('noto-sans'));

export const FONTS: TFontDictionary = {
    NotoSans: {
        normal: font('noto-sans', '400Regular', 'NotoSans_400Regular.ttf'),
        bold: font('noto-sans', '700Bold', 'NotoSans_700Bold.ttf'),
    },
    NotoSansSemiBold: {
        normal: font('noto-sans', '600SemiBold', 'NotoSans_600SemiBold.ttf'),
        bold: font('noto-sans', '600SemiBold', 'NotoSans_600SemiBold.ttf'),
    },
    NotoSansBlack: {
        normal: font('noto-sans', '900Black', 'NotoSans_900Black.ttf'),
        bold: font('noto-sans', '900Black', 'NotoSans_900Black.ttf'),
    },
    NotoSansArabic: {
        normal: font('noto-sans-arabic', '400Regular', 'NotoSansArabic_400Regular.ttf'),
        bold: font('noto-sans-arabic', '700Bold', 'NotoSansArabic_700Bold.ttf'),
    },
    NotoSansThaana: {
        normal: font('noto-sans-thaana', '400Regular', 'NotoSansThaana_400Regular.ttf'),
        bold: font('noto-sans-thaana', '700Bold', 'NotoSansThaana_700Bold.ttf'),
    },
    NotoSansKhmer: {
        normal: font('noto-sans-khmer', '400Regular', 'NotoSansKhmer_400Regular.ttf'),
        bold: font('noto-sans-khmer', '700Bold', 'NotoSansKhmer_700Bold.ttf'),
    },
};
