import { Db } from "mongodb";

let dbRef: Db;

export function getDb() {
    return dbRef;
}

export function setDb(db: Db) {
    dbRef = db;
}