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
  /** S4: present (true) only on an occupied table whose student said they leave soon (rule R3). */
  leavingSoon?: true;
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
  | "UNAUTHORIZED"
  | "STAFF_DISABLED"
  | "CHECKIN_CHANGED"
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

/** Body of POST /api/tables/{id}/leaving, status 200. */
export interface LeavingResponse {
  table: Table;
}

/** Body of POST /api/tables/{id}/checkout, status 200. */
export interface CheckOutResponse {
  table: Table;
}

/** S5: one table in the staff view, with the times of its check-in. */
export interface StaffTable extends Table {
  /** Present on an occupied table: when the check-in started and when it ends (R2). */
  checkedInAt?: string;
  expiresAt?: string;
}

/** S5: counts shown at the top of the staff view. */
export interface StaffSummary {
  tables: number;
  free: number;
  occupied: number;
  leavingSoon: number;
  openToCompany: number;
  seats: number;
  freeSeats: number;
}

/** Body of GET /api/staff/tables. */
export interface StaffTablesResponse {
  tables: StaffTable[];
  summary: StaffSummary;
}

/** Body of POST /api/staff/tables/{id}/release, status 200. */
export interface StaffReleaseResponse {
  table: Table;
}

export interface ErrorBody {
  error: { code: ErrorCode; message: string };
}
