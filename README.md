# Ehsan KGS Hardware — Gujranwala

Hardware trading & stock system in the Capri theme/header style.

## Run
```bash
npm install
npm run dev
```
Open http://localhost:3000

Demo login: `admin` / `admin123`

## Modules
Dashboard, Sale Purchase (Invoices with print in the client's sample layout, Sales, Purchases), Receivable, Payable, Employee Management, Stock, Reports, Settings & Radar, AI Chat board.

Every list has Edit + Delete and Excel Import/Export. Save buttons disable while saving with a duplicate guard. Invoice print shows Customer Name, Address, Invoice No, Date, Sale Type, Sr.No / Product Name / QTY / RATE / Gross Amount, TOTAL, PREVIOUS and GRAND TOTAL, with the KGS logo and PTCL NO: 0554808273.

Data is stored in browser localStorage with removable demo data (Settings → clear/reset). For real multi-user client use, connect a server database.
