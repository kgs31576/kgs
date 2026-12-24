"use client";
import CrudSection, { type CrudRow } from "@/components/ui/CrudSection";
import { useData } from "@/lib/supabase/store";
import { money } from "@/lib/core/calc";
import { moneyFormat, employeeBalance } from "@/modules/shared/helpers";
import { SummaryCard } from "@/modules/shared/SummaryCard";
export function EmployeesModule() {
  const { db } = useData();
  const rows: CrudRow[] = db.employees.map((r) => ({ ...r, _balance: employeeBalance(r) }));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <SummaryCard label="Employees" value={String(db.employees.length)} />
        <SummaryCard label="Total Monthly Salary" value={money(db.employees.reduce((s, r) => s + r.salary, 0))} />
        <SummaryCard label="Advances Given" value={money(db.employees.reduce((s, r) => s + r.advance, 0))} />
        <SummaryCard label="Salary Balance" value={money(db.employees.reduce((s, r) => s + employeeBalance(r), 0))} strong />
      </div>
      <CrudSection
        title="Employee Management"
        collection="employees"
        rows={rows}
        exportName="employees"
        fields={[
          { key: "name", label: "Name", type: "text", required: true },
          { key: "role", label: "Role / Designation", type: "text" },
          { key: "phone", label: "Phone", type: "tel" },
          { key: "salary", label: "Monthly Salary", type: "number", required: true },
          { key: "advance", label: "Advance", type: "number" },
          { key: "joinDate", label: "Joining Date", type: "date" },
        ]}
        columns={[
          { key: "name", label: "Name" },
          { key: "role", label: "Role", format: (v) => String(v || "-") },
          { key: "phone", label: "Phone", format: (v) => String(v || "-") },
          { key: "salary", label: "Salary", format: moneyFormat },
          { key: "advance", label: "Advance", format: moneyFormat },
          { key: "_balance", label: "Balance", format: moneyFormat },
          { key: "joinDate", label: "Joining Date", format: (v) => String(v || "-") },
        ]}
      />
    </div>
  );
}

/* ---------------- Reports ---------------- */

