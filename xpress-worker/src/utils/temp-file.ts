import fs from 'fs';
import { ObjectId } from 'mongodb';
import path from 'path';

export type TempFileWriteStream = {
    writer: fs.WriteStream;
    cleanup: () => void;
}

export function createTempFileWriteStream(filename: string): TempFileWriteStream {
    const fileId = new ObjectId();
    const localDirPath = path.join(process.cwd(), 'tmp', fileId.toString());

    fs.mkdirSync(localDirPath, { recursive: true});

    const localFilePath = path.join(localDirPath, filename);

    const writer = fs.createWriteStream(localFilePath);

    return {
        writer,
        cleanup: () => {
            fs.unlinkSync(localFilePath);
            fs.rmdirSync(localDirPath);
        }
    }
}

export type TempFilePath = {
    localFilePath: string;
    cleanup: () => void;
}

export function createTempFilePath(filename: string): TempFilePath {
    const fileId = new ObjectId();
    const localDirPath = path.join(process.cwd(), 'tmp', fileId.toString());

    fs.mkdirSync(localDirPath, { recursive: true});

    const localFilePath = path.join(localDirPath, filename);

    return {
        localFilePath,
        cleanup: () => {
            fs.unlinkSync(localFilePath);
            fs.rmdirSync(localDirPath);
        }
    }
}
