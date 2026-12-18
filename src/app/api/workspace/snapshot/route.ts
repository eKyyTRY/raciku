// Backward-compatible route for clients that still have the previous URL open.
// The handler now accepts and persists relational deltas through `/api/workspace`.
export { GET, PUT } from "../route";
