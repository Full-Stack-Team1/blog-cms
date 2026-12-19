// Accounts of the browser tests. They exist only in e2e/.data, the local database made again on every run.
export const PORT = 8799;
const account = (loginId, nickname) => ({ loginId, nickname, password: "e2e-only-pass-1" });
export const ADMIN = account("e2eadmin", "시험운영");
export const WRITER = account("e2ewriter", "시험작가");
export const READER = account("e2ereader", "시험독자");
