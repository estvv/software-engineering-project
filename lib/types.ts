// Shapes shared by C1 and C2. They follow docs/API_contract.md, section 1.

export type TableStatus = "free" | "occupied";

/** One table of the layout (C3). */
export interface LayoutTable {
  id: string;
  row: number;
  col: number;
  /** Rows and columns the table covers on the map (default 1): long tables. */
  rowSpan?: number;
  colSpan?: number;
  /** Number of chairs at the table, shown on the map. */
  seats?: number;
}

/** Table representation returned by the API. */
export interface Table extends LayoutTable {
  status: TableStatus;
  /** S3: present (true) only on an occupied table whose student is open to company. */
  openToCompany?: true;
}

/** Result of GET /api/tables. */
export interface TablesResponse {
  tables: Table[];
  noFreeTable: boolean;
}

export type ErrorCode =
  | "TABLE_NOT_FOUND"
  | "INVALID_BODY"
  | "TABLE_OCCUPIED"
  | "TABLE_NOT_OCCUPIED"
  | "INVALID_TOKEN"
  | "INTERNAL_ERROR";

/** Body of POST /api/tables/{id}/checkin, status 201. */
export interface CheckInResponse {
  table: Table;
  checkinToken: string;
  expiresAt: string;
}

/** Body of POST /api/tables/{id}/company, status 200. */
export interface CompanyResponse {
  table: Table;
}

/** Body of POST /api/tables/{id}/checkout, status 200. */
export interface CheckOutResponse {
  table: Table;
}

export interface ErrorBody {
  error: { code: ErrorCode; message: string };
}
