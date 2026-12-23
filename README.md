# Workbridge
Needs Node.js (LTS) and MySQL or XAMPP.

1. Database: import `server/schema.sql` (phpMyAdmin > Import), or run `mysql -u root -p < server/schema.sql`
2. Server (terminal 1): `cd server`, `npm install`, `npm start`
   If your MySQL has a password, set the DB_PASSWORD environment variable first.
3. Front end (terminal 2): `cd client`, `npm install`, `npm run dev`
4. Open http://localhost:5173

Demo: register a Freelancer, then a Client. Client creates a project, adds and funds a milestone.
Freelancer logs hours and submits a file. Client approves or requests changes.

Structure: client/src/api.js (model), main.jsx (views and controllers), server/server.js (business rules), MySQL (data).
