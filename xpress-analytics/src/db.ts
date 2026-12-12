import { Db } from 'mongodb';

let dbRef: Db;
export function setDb(db: Db) {
    dbRef = db;
}

export function getDb() {
    return dbRef;
}